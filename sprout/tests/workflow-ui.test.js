import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { STORAGE_KEY } from '../src/storage.js';

let listeners = [];
function cleanup() {
  for (const [target, spy] of listeners) {
    for (const args of spy.mock.calls) target.removeEventListener(...args);
    spy.mockRestore();
  }
  listeners = [];
  vi.clearAllTimers();
  document.body.replaceChildren();
}

async function mountApp(initialState, route = '#/plan') {
  cleanup();
  vi.resetModules();
  if (initialState !== undefined) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialState));
  }
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  window.location.hash = route;
  listeners = [window, document].map(target => [target, vi.spyOn(target, 'addEventListener')]);
  await import('../src/main.js');
  vi.advanceTimersByTime(50);
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('validates, creates, edits, completes, deletes, and resets tasks across views', async () => {
  await mountApp({ energy: 'okay', tasks: [] }, '#/plan');

  // Empty task name is rejected with an accessible alert.
  const singleForm = document.querySelector('form[data-a="single"]');
  singleForm.elements.t.value = '   ';
  singleForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(singleForm.querySelector('[role="alert"]').textContent).toContain('Enter a task name');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').tasks || []).toHaveLength(0);

  // Create a valid task.
  singleForm.elements.t.value = 'Read chapter 4';
  singleForm.elements.s.value = 'Biology';
  singleForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  let saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  expect(saved.tasks).toHaveLength(1);
  const taskId = saved.tasks[0].id;

  // Edit title, minutes, and notes.
  document.querySelector(`#ed${taskId}`).click();
  const editForm = document.querySelector('form[data-a="save"]');
  editForm.elements.t.value = 'Summarise chapter 4';
  editForm.elements.m.value = '45';
  editForm.elements.notes.value = 'Focus on key terms';
  editForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  expect(saved.tasks[0]).toMatchObject({
    t: 'Summarise chapter 4',
    s: 'Biology',
    m: 45,
    notes: 'Focus on key terms',
  });

  // Completing and uncompleting on Today updates progress bar accurately.
  window.location.hash = '#/today';
  window.dispatchEvent(new Event('hashchange'));
  const checkbox = document.querySelector(`#c${taskId}`);
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  expect(document.querySelector('[aria-label="Tasks done"]').getAttribute('aria-valuenow')).toBe('1');
  expect(document.querySelector('[aria-label="Tasks done"]').getAttribute('aria-valuemax')).toBe('1');

  const checkboxAgain = document.querySelector(`#c${taskId}`);
  checkboxAgain.checked = false;
  checkboxAgain.dispatchEvent(new Event('change', { bubbles: true }));
  expect(document.querySelector('[aria-label="Tasks done"]').getAttribute('aria-valuenow')).toBe('0');

  // Return to My tasks and delete task.
  window.location.hash = '#/plan';
  window.dispatchEvent(new Event('hashchange'));
  document.querySelector(`#x${taskId}`).click();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).tasks).toHaveLength(0);
});

it('restores settings, tasks, energy, and Pomodoro state after reload and handles blocked storage', async () => {
  await mountApp({
    energy: 'great',
    name: 'Alex',
    set: { dys: 0, size: 18, hc: 0, rm: 1, calm: 0, theme: 'dark' },
    pomodoro: { focusMinutes: 30, shortBreakMinutes: 6, longBreakMinutes: 15, longBreakInterval: 4, customized: true, sound: false },
    tasks: [{ id: 10, s: 'Maths', t: 'Integration drill', m: 30, tiny: 'Solve #1', done: false }],
    focusHistory: [{ id: 'f-1', completedAt: '2026-12-29T08:00:00.000Z', date: '2026-12-29', durationMinutes: 30, mode: 'focus', status: 'completed' }],
  }, '#/today');

  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  expect(document.documentElement.style.fontSize).toBe('18px');
  expect(document.querySelector('#main').textContent).toContain('Start 30-min focus');

  // Simulate storage quota failure when saving changes.
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError');
  });
  const checkbox = document.querySelector('#c10');
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  expect(document.querySelector('#err').hidden).toBe(false);
});
