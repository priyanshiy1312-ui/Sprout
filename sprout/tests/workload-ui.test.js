import { expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { localDateKey } from '../src/recurrence.js';

it('renders workload insights, persists dismissals, restores suggestions, and never mutates tasks', async () => {
  localStorage.clear();
  const today = localDateKey(new Date());
  const seededState = {
    set: { dys: 0, size: 16, hc: 0, rm: 1, calm: 0, theme: 'auto' },
    name: 'Sam',
    subs: ['Maths', 'Physics'],
    energy: 'low',
    energyDate: today,
    tasks: [
      { id: 101, t: 'Mock exam', s: 'Maths', m: 120, tiny: 'Open page 1', done: false, deadline: today },
      { id: 102, t: 'Lab report', s: 'Physics', m: 60, tiny: 'Outline intro', done: false, deadline: '2020-01-01' },
    ],
    hist: [],
    completionHistory: [],
    occurrenceHistory: [],
    focusHistory: [],
    workload: { dismissed: {}, snapshots: [] },
  };
  localStorage.setItem('sprout.v1', JSON.stringify(seededState));

  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
  window.location.hash = '#/insights';
  await import('../src/main.js');
  await new Promise(resolve => setTimeout(resolve, 20));

  const section = document.querySelector('[aria-labelledby="workload-title"]');
  expect(section).toBeTruthy();
  expect(section.textContent).toContain('not a medical or psychological assessment');
  expect(section.querySelectorAll('.wl-item').length).toBeGreaterThanOrEqual(2);

  // Tasks remain untouched automatically.
  const beforeDismiss = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(beforeDismiss.tasks).toHaveLength(2);
  expect(beforeDismiss.tasks.every(task => task.done === false)).toBe(true);

  const initialCount = section.querySelectorAll('.wl-item').length;
  const firstDismiss = section.querySelector('[data-a="wl-dismiss"]');
  const dismissedKey = firstDismiss.dataset.v;
  firstDismiss.click();

  const updated = document.querySelector('[aria-labelledby="workload-title"]');
  expect(updated.querySelectorAll('.wl-item')).toHaveLength(initialCount - 1);
  expect(updated.textContent).toContain('Show dismissed suggestions (1)');

  const saved = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(saved.workload.dismissed[dismissedKey]).toBe(today);
  expect(saved.tasks.every(task => task.done === false)).toBe(true);

  // Restore dismissed suggestions.
  updated.querySelector('[data-a="wl-restore"]').click();
  const restored = document.querySelector('[aria-labelledby="workload-title"]');
  expect(restored.querySelectorAll('.wl-item')).toHaveLength(initialCount);
  expect(JSON.parse(localStorage.getItem('sprout.v1')).workload.dismissed).toEqual({});

  // Today view shows compact workload card while active suggestions exist.
  window.location.hash = '#/today';
  window.dispatchEvent(new Event('hashchange'));
  expect(document.querySelector('[aria-labelledby="wl-today-title"]')).toBeTruthy();
});
