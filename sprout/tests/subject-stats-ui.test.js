import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';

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

async function mountApp(initialState, route = '#/checkin') {
  cleanup();
  vi.resetModules();
  if (initialState) localStorage.setItem('sprout.v1', JSON.stringify(initialState));
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  window.location.hash = route;
  listeners = [window, document].map(target => [target, vi.spyOn(target, 'addEventListener')]);
  await import('../src/main.js');
  vi.advanceTimersByTime(50);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-26T10:00:00.000Z'));
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const go = hash => { window.location.hash = hash; window.dispatchEvent(new Event('hashchange')); };

it('saves the picked subject with the session', async () => {
  await mountApp({ energy: 'okay', tasks: [{ id: 1, t: 'Algebra', s: 'Maths', m: 25 }], subs: ['History'] }, '#/focus');
  go('#/focus');
  const picker = document.querySelector('#study-task');
  picker.value = '1';
  picker.dispatchEvent(new Event('change', { bubbles: true }));
  vi.advanceTimersByTime(5 * 60 * 1000);
  document.querySelector('[data-a="tfinish"]').click();

  const saved = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(saved.focusHistory[0].subject).toBe('Maths');

  go('#/insights');
  const card = () => document.querySelector('#insights-subjects').textContent;
  expect(card()).toContain('Most studied: Maths');
  expect(card()).toContain('Least studied: History');
  expect(card()).toContain('5 min');
});