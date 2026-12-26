import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POMODORO,
  MAX_FOCUS_HISTORY,
  advanceTimer,
  applyTimerDurations,
  formatTime,
  newFocusTimer,
  normalizePomodoroSettings,
  pauseOrResume,
  recommendedBreakType,
  recordFocusSession,
  resetTimer,
  sanitizeFocusHistory,
  summarizeFocusHistory,
  switchTimerMode,
} from '../src/focus-timer.js';

describe('focus timer transitions', () => {
  it('starts a focus session with duration from energy level', () => {
    expect(newFocusTimer(10)).toMatchObject({ left: 600, total: 600, run: true, mode: 'focus' });
    expect(newFocusTimer(25)).toMatchObject({ left: 1500, total: 1500 });
  });

  it('counts down one second per running tick', () => {
    const start = newFocusTimer(10);
    expect(advanceTimer(start).left).toBe(599);
    expect(start.left).toBe(600);
    expect(formatTime(599)).toBe('09:59');
  });

  it('pauses and resumes without losing progress', () => {
    const paused = pauseOrResume(advanceTimer(newFocusTimer(10)));
    expect(advanceTimer(paused)).toEqual(paused);
    expect(pauseOrResume(paused)).toMatchObject({ run: true, left: 599 });
  });

  it('offers a five-minute break and resets focus when returning', () => {
    const start = newFocusTimer(25);
    const breakTime = switchTimerMode(start);
    expect(breakTime).toMatchObject({ mode: 'break', left: 300, total: 300, run: true });
    expect(switchTimerMode(breakTime)).toMatchObject({
      mode: 'focus', left: 1500, total: 1500, run: true,
    });
  });

  it('stops at zero, never goes negative and formats completion', () => {
    const nearlyDone = { ...newFocusTimer(10), left: 1 };
    const finished = advanceTimer(nearlyDone);
    expect(finished).toMatchObject({ left: 0, run: false });
    expect(advanceTimer(finished)).toEqual(finished);
    expect(formatTime(finished.left)).toBe('00:00');
  });

  it('supports custom focus, short break, and long break durations', () => {
    const timer = newFocusTimer(40, {
      shortBreakMinutes: 8,
      longBreakMinutes: 20,
      longBreakInterval: 3,
    });
    expect(timer).toMatchObject({
      mode: 'focus',
      left: 2400,
      total: 2400,
      shortBreak: 480,
      longBreak: 1200,
      longBreakInterval: 3,
    });
    expect(switchTimerMode(timer, 'shortBreak')).toMatchObject({
      mode: 'break', breakType: 'short', left: 480, total: 480, run: true,
    });
    expect(switchTimerMode(timer, 'longBreak')).toMatchObject({
      mode: 'break', breakType: 'long', left: 1200, total: 1200, run: true,
    });
    expect(switchTimerMode(switchTimerMode(timer, 'longBreak'), 'focus')).toMatchObject({
      mode: 'focus', breakType: null, left: 2400, total: 2400, run: true,
    });
  });

  it('normalizes and clamps invalid Pomodoro settings', () => {
    expect(normalizePomodoroSettings({
      focusMinutes: 999,
      shortBreakMinutes: 0,
      longBreakMinutes: 'bad',
      longBreakInterval: 1,
      sound: true,
      customized: true,
    })).toEqual({
      focusMinutes: 120,
      shortBreakMinutes: 1,
      longBreakMinutes: DEFAULT_POMODORO.longBreakMinutes,
      longBreakInterval: 2,
      sound: true,
      customized: true,
    });
  });

  it('resets the active timer paused at its full duration', () => {
    const progressed = advanceTimer(advanceTimer(newFocusTimer(15)));
    expect(resetTimer(progressed)).toMatchObject({ left: 900, total: 900, run: false, recorded: false });
  });

  it('applies updated durations only to the matching active phase', () => {
    const running = advanceTimer(newFocusTimer(25));
    const onlyBreakChanged = applyTimerDurations(running, {
      focusMinutes: 25,
      shortBreakMinutes: 7,
      longBreakMinutes: 20,
    });
    expect(onlyBreakChanged).toMatchObject({ left: 1499, total: 1500, shortBreak: 420, longBreak: 1200 });

    const focusChanged = applyTimerDurations(running, {
      focusMinutes: 30,
      shortBreakMinutes: 7,
      longBreakMinutes: 20,
    });
    expect(focusChanged).toMatchObject({ left: 1800, total: 1800 });
  });

  it('records completed focus sessions once and suggests long break after the cycle interval', () => {
    const now = new Date('2026-12-26T10:00:00.000Z');
    const finished = advanceTimer({ ...newFocusTimer(25, { longBreakInterval: 2, completedFocus: 1 }), left: 1 });
    const first = recordFocusSession([], finished, { now, dateKey: '2026-12-26', energy: 'okay' });
    expect(first.entry).toMatchObject({
      date: '2026-12-26',
      durationMinutes: 25,
      mode: 'focus',
      energy: 'okay',
    });
    expect(first.history).toHaveLength(1);
    expect(first.timer.completedFocus).toBe(2);
    expect(recommendedBreakType(first.timer)).toBe('long');
    expect(switchTimerMode(first.timer)).toMatchObject({ mode: 'break', breakType: 'long', left: 900 });

    const duplicate = recordFocusSession(first.history, first.timer, { now, dateKey: '2026-12-26' });
    expect(duplicate.entry).toBeNull();
    expect(duplicate.history).toHaveLength(1);

    const finishedBreak = advanceTimer({ ...switchTimerMode(finished, 'shortBreak'), left: 1 });
    expect(recordFocusSession(first.history, finishedBreak, { now }).entry).toBeNull();
  });

  it('sanitizes and summarizes focus session history with a cap', () => {
    const valid = Array.from({ length: MAX_FOCUS_HISTORY + 5 }, (_, i) => ({
      id: `s-${i}`,
      completedAt: '2026-12-26T08:00:00.000Z',
      date: i === MAX_FOCUS_HISTORY + 4 ? '2026-12-26' : '2026-12-25',
      durationMinutes: 25,
      mode: 'focus',
    }));
    const cleaned = sanitizeFocusHistory([...valid, null, { id: 'bad', durationMinutes: -5, mode: 'focus' }]);
    expect(cleaned).toHaveLength(MAX_FOCUS_HISTORY);
    const summary = summarizeFocusHistory(cleaned, '2026-12-26');
    expect(summary).toEqual({
      totalSessions: MAX_FOCUS_HISTORY,
      totalMinutes: MAX_FOCUS_HISTORY * 25,
      todaySessions: 1,
      todayMinutes: 25,
    });
  });
});
