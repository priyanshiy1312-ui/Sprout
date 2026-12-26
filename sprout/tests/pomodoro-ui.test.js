import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-26T10:00:00.000Z'));
  localStorage.clear();
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('customizes Pomodoro durations, records completed sessions, notifies, and displays history', async () => {
  const notifications = [];
  class MockNotification {
    static permission = 'granted';
    static requestPermission = vi.fn(async () => 'granted');
    constructor(title, options) {
      notifications.push({ title, body: options?.body });
    }
  }
  vi.stubGlobal('Notification', MockNotification);

  window.location.hash = '#/checkin';
  await import('../src/main.js');
  vi.advanceTimersByTime(50);

  document.querySelector('[data-a="energy"][data-v="okay"]').click();
  window.location.hash = '#/focus';
  window.dispatchEvent(new Event('hashchange'));

  // Default focus duration is 25:00
  expect(document.querySelector('#tm').textContent).toBe('25:00');

  // Customize durations: 1-min focus, 2-min short break, 10-min long break
  const form = document.querySelector('form[data-a="pomo-save"]');
  form.elements.focusMinutes.value = '0';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(form.querySelector('#pomo-error').textContent).toContain('Focus duration');

  form.elements.focusMinutes.value = '1';
  form.elements.shortBreakMinutes.value = '2';
  form.elements.longBreakMinutes.value = '10';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

  expect(document.querySelector('#tm').textContent).toBe('01:00');

  // Switch to short break and long break modes
  document.querySelector('[data-a="tmode"][data-v="shortBreak"]').click();
  expect(document.querySelector('#tm').textContent).toBe('02:00');
  document.querySelector('[data-a="tmode"][data-v="longBreak"]').click();
  expect(document.querySelector('#tm').textContent).toBe('10:00');
  document.querySelector('[data-a="tmode"][data-v="focus"]').click();
  expect(document.querySelector('#tm').textContent).toBe('01:00');

  // Pause & resume work correctly
  document.querySelector('#pb').click();
  expect(document.querySelector('#pb').textContent).toBe('Resume');
  vi.advanceTimersByTime(5000);
  expect(document.querySelector('#tm').textContent).toBe('01:00');
  document.querySelector('#pb').click();
  expect(document.querySelector('#pb').textContent).toBe('Pause');

  // Complete the 1-minute focus session
  vi.advanceTimersByTime(60_000);
  expect(document.querySelector('#tm').textContent).toBe('00:00');
  expect(document.querySelector('#pb').textContent).toBe('Restart');
  expect(document.querySelector('#fm').textContent).toContain('Focus session complete');
  expect(notifications).toHaveLength(1);
  expect(notifications[0].title).toBe('Sprout');

  // Persisted to localStorage and displayed in history
  const persisted = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(persisted.pomodoro).toMatchObject({
    focusMinutes: 1,
    shortBreakMinutes: 2,
    longBreakMinutes: 10,
    customized: true,
  });
  expect(persisted.focusHistory).toHaveLength(1);
  expect(persisted.focusHistory[0]).toMatchObject({ durationMinutes: 1, mode: 'focus', energy: 'okay' });
  expect(document.querySelector('#focus-history').textContent).toContain('Session history (1)');
  expect(document.querySelector('#focus-history').textContent).toContain('1-min focus');

  // Insights view also shows focus session history
  window.location.hash = '#/insights';
  window.dispatchEvent(new Event('hashchange'));
  expect(document.querySelector('#insights-focus').textContent).toContain('1 session completed');
});
