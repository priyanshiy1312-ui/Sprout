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

it('customizes Pomodoro durations, validates strictly, records completed sessions, notifies, and filters/clears history', async () => {
  const notifications = [];
  class MockNotification {
    static permission = 'granted';
    static requestPermission = vi.fn(async () => 'granted');
    constructor(title, options) {
      notifications.push({ title, body: options?.body });
    }
  }
  vi.stubGlobal('Notification', MockNotification);

  await mountApp(null, '#/checkin');
  document.querySelector('[data-a="energy"][data-v="okay"]').click();
  window.location.hash = '#/focus';
  window.dispatchEvent(new Event('hashchange'));

  // Default focus duration is 25:00
  expect(document.querySelector('#tm').textContent).toBe('25:00');

  // Strict validation rejects decimals and zero
  const form = document.querySelector('form[data-a="pomo-save"]');
  form.elements.focusMinutes.value = '0';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(form.querySelector('#pomo-error').textContent).toContain('Focus duration');

  form.elements.focusMinutes.value = '1.5';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(form.querySelector('#pomo-error').textContent).toContain('whole number');

  form.elements.focusMinutes.value = '1';
  form.elements.shortBreakMinutes.value = '2';
  form.elements.longBreakMinutes.value = '10';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

  expect(document.querySelector('#tm').textContent).toBe('01:00');

  // Mode switching
  document.querySelector('[data-a="tmode"][data-v="shortBreak"]').click();
  expect(document.querySelector('#tm').textContent).toBe('02:00');
  document.querySelector('[data-a="tmode"][data-v="longBreak"]').click();
  expect(document.querySelector('#tm').textContent).toBe('10:00');
  document.querySelector('[data-a="tmode"][data-v="focus"]').click();
  expect(document.querySelector('#tm').textContent).toBe('01:00');

  // Pause & resume work accurately
  document.querySelector('#pb').click();
  expect(document.querySelector('#pb').textContent).toBe('Resume');
  vi.advanceTimersByTime(5000);
  expect(document.querySelector('#tm').textContent).toBe('01:00');
  document.querySelector('#pb').click();
  expect(document.querySelector('#pb').textContent).toBe('Pause');

  // Complete session
  vi.advanceTimersByTime(60_000);
  expect(document.querySelector('#tm').textContent).toBe('00:00');
  expect(document.querySelector('#pb').textContent).toBe('Restart');
  expect(document.querySelector('#fm').textContent).toContain('Focus session complete');
  expect(notifications).toHaveLength(1);
  expect(notifications[0].title).toBe('Sprout');

  // Record a cancelled session after 10s of progress
  document.querySelector('#pb').click();
  vi.advanceTimersByTime(10_000);
  document.querySelector('#rb').click();

  const persisted = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(persisted.pomodoro).toMatchObject({
    focusMinutes: 1,
    shortBreakMinutes: 2,
    longBreakMinutes: 10,
    customized: true,
  });
  expect(persisted.focusHistory).toHaveLength(2);
  expect(persisted.focusHistory[0]).toMatchObject({ durationMinutes: 1, status: 'completed', energy: 'okay' });
  expect(persisted.focusHistory[1]).toMatchObject({ status: 'cancelled', elapsedSeconds: 10 });

  // Filter session history by status
  const statusSelect = document.querySelector('#fh-status');
  statusSelect.value = 'cancelled';
  statusSelect.dispatchEvent(new Event('change', { bubbles: true }));
  expect(document.querySelectorAll('.fh-list li')).toHaveLength(1);
  expect(document.querySelector('.fh-list').textContent).toContain('Cancelled');

  // Clear history requires confirmation (Cancel keeps it, Confirm clear removes it)
  document.querySelector('#fh-clear-btn').click();
  expect(document.querySelector('#fh-confirm-btn')).toBeTruthy();
  document.querySelector('[data-a="fh-cancel-clear"]').click();
  expect(JSON.parse(localStorage.getItem('sprout.v1')).focusHistory).toHaveLength(2);

  document.querySelector('#fh-clear-btn').click();
  document.querySelector('#fh-confirm-btn').click();
  expect(JSON.parse(localStorage.getItem('sprout.v1')).focusHistory).toHaveLength(0);
});

it('restores an active focus timer accurately across page reload and handles denied notifications gracefully', async () => {
  vi.stubGlobal('Notification', { permission: 'denied' });
  let clock = Date.parse('2026-12-26T10:00:00.000Z');
  vi.spyOn(Date, 'now').mockImplementation(() => clock);

  await mountApp({ energy: 'low' }, '#/focus');
  // Energy-based Low default preserved when uncustomized (10 minutes)
  expect(document.querySelector('#tm').textContent).toBe('10:00');
  expect(document.querySelector('#timer-settings').textContent).toContain('blocked in browser settings');

  // Advance 2 minutes, then simulate full page reload
  clock += 120_000;
  vi.advanceTimersByTime(120_000);
  expect(document.querySelector('#tm').textContent).toBe('08:00');

  const savedBeforeReload = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(savedBeforeReload.activeTimer).toMatchObject({ mode: 'focus', run: true });
  await mountApp(savedBeforeReload, '#/focus');
  expect(document.querySelector('#tm').textContent).toBe('08:00');

  // Advance remaining 8 minutes; in-app completion alert still appears despite denied Notification permission
  clock += 480_000;
  vi.advanceTimersByTime(480_000);
  expect(document.querySelector('#tm').textContent).toBe('00:00');
  expect(document.querySelector('#fm').textContent).toContain('Focus session complete');
});

it('keeps paused sessions paused across reload and does not duplicate completion records or notifications', async () => {
  const notifications = [];
  class MockNotification {
    static permission = 'granted';
    static requestPermission = vi.fn(async () => 'granted');
    constructor(title, options) {
      notifications.push({ title, body: options?.body });
    }
  }
  vi.stubGlobal('Notification', MockNotification);

  let clock = Date.parse('2026-12-26T10:00:00.000Z');
  vi.spyOn(Date, 'now').mockImplementation(() => clock);

  await mountApp({ energy: 'low' }, '#/focus');
  expect(document.querySelector('#tm').textContent).toBe('10:00');

  // Run for 90 seconds, then pause at 08:30
  clock += 90_000;
  vi.advanceTimersByTime(90_000);
  document.querySelector('#pb').click();
  expect(document.querySelector('#tm').textContent).toBe('08:30');
  expect(document.querySelector('#pb').textContent).toBe('Resume');

  // Time passes while paused, then page reloads
  const savedPaused = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(savedPaused.activeTimer).toMatchObject({ mode: 'focus', run: false, left: 510, endsAt: null });

  clock += 300_000;
  await mountApp(savedPaused, '#/focus');
  expect(document.querySelector('#tm').textContent).toBe('08:30');
  expect(document.querySelector('#pb').textContent).toBe('Resume');

  // Still paused after more time passes
  clock += 60_000;
  vi.advanceTimersByTime(60_000);
  expect(document.querySelector('#tm').textContent).toBe('08:30');

  // Resume and let the session expire while away, then reload
  document.querySelector('#pb').click();
  expect(document.querySelector('#pb').textContent).toBe('Pause');
  const savedRunning = JSON.parse(localStorage.getItem('sprout.v1'));

  clock += 520_000;
  await mountApp(savedRunning, '#/focus');
  expect(document.querySelector('#tm').textContent).toBe('00:00');
  expect(document.querySelector('#pb').textContent).toBe('Restart');
  const afterComplete = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(afterComplete.focusHistory).toHaveLength(1);
  expect(afterComplete.activeTimer.recorded).toBe(true);
  expect(notifications).toHaveLength(1);

  // Reloading again does not duplicate the record or notification
  await mountApp(afterComplete, '#/focus');
  expect(JSON.parse(localStorage.getItem('sprout.v1')).focusHistory).toHaveLength(1);
  expect(notifications).toHaveLength(1);

  // Stale recorded:false snapshot with an already-recorded sessionId is suppressed and marked recorded
  const stale = {
    ...afterComplete,
    activeTimer: { ...afterComplete.activeTimer, recorded: false },
  };
  await mountApp(stale, '#/focus');
  const afterStale = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(afterStale.focusHistory).toHaveLength(1);
  expect(afterStale.activeTimer.recorded).toBe(true);
  expect(notifications).toHaveLength(1);

  // Completed break does not re-notify on reload
  await mountApp({
    ...afterStale,
    activeTimer: {
      on: true,
      mode: 'break',
      breakType: 'short',
      total: 300,
      left: 5,
      run: true,
      endsAt: clock + 5_000,
      recorded: false,
      sessionId: 'brk-1',
    },
  }, '#/focus');
  clock += 10_000;
  vi.advanceTimersByTime(10_000);
  expect(notifications).toHaveLength(2);
  const afterBreak = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(afterBreak.activeTimer.recorded).toBe(true);

  await mountApp(afterBreak, '#/focus');
  expect(notifications).toHaveLength(2);
});
