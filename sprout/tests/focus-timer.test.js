import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POMODORO,
  MAX_FOCUS_HISTORY,
  advanceTimer,
  applyTimerDurations,
  filterFocusHistory,
  formatTime,
  newFocusTimer,
  normalizePomodoroSettings,
  pauseOrResume,
  recommendedBreakType,
  recordFocusSession,
  resetTimer,
  sanitizeActiveTimer,
  sanitizeFocusHistory,
  summarizeFocusHistory,
  switchTimerMode,
  syncTimer,
  validateDurationInput,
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
    expect(summary).toMatchObject({
      totalSessions: MAX_FOCUS_HISTORY,
      totalMinutes: MAX_FOCUS_HISTORY * 25,
      todaySessions: 1,
      todayMinutes: 25,
      interruptedSessions: 0,
      allEntries: MAX_FOCUS_HISTORY,
    });
  });

  it('syncs running timers against wall-clock time across pauses and tab switches', () => {
    const startMs = 1_000_000;
    const timer = newFocusTimer(10, { nowMs: startMs });
    expect(timer.endsAt).toBe(startMs + 600_000);

    // 250s elapsed in background tab
    const synced = syncTimer(timer, startMs + 250_000);
    expect(synced).toMatchObject({ left: 350, run: true });

    // Pause freezes remaining time and clears endsAt
    const paused = pauseOrResume(synced, startMs + 255_000);
    expect(paused).toMatchObject({ left: 345, run: false, endsAt: null });
    expect(syncTimer(paused, startMs + 900_000)).toEqual(paused);

    // Resume recomputes endsAt from frozen remaining time
    const resumed = pauseOrResume(paused, startMs + 900_000);
    expect(resumed).toMatchObject({ left: 345, run: true, endsAt: startMs + 900_000 + 345_000 });

    // Past endsAt stops cleanly at zero
    expect(syncTimer(resumed, resumed.endsAt + 10_000)).toMatchObject({ left: 0, run: false, endsAt: null });
  });

  it('tracks completed, interrupted, and cancelled sessions accurately without duplicates', () => {
    const now = new Date('2026-12-26T12:00:00.000Z');
    const started = newFocusTimer(25, { nowMs: now.getTime(), sessionId: 'sess-1' });
    // Zero elapsed time is not recorded as interrupted/cancelled
    expect(recordFocusSession([], started, { now, status: 'interrupted' }).entry).toBeNull();

    // Partial session interrupted after 5 minutes
    const partial = { ...started, left: 1200 };
    const interrupted = recordFocusSession([], partial, { now, dateKey: '2026-12-26', status: 'interrupted' });
    expect(interrupted.entry).toMatchObject({
      sessionId: 'sess-1',
      status: 'interrupted',
      plannedMinutes: 25,
      elapsedSeconds: 300,
      durationMinutes: 5,
    });
    expect(interrupted.timer.completedFocus).toBe(0);

    // Same sessionId cannot be recorded again even with a fresh timer copy
    const dup = recordFocusSession(interrupted.history, { ...partial, recorded: false }, { now, status: 'completed' });
    expect(dup.entry).toBeNull();
    expect(dup.history).toHaveLength(1);

    // Summary excludes interrupted sessions from completed totals
    expect(summarizeFocusHistory(interrupted.history, '2026-12-26')).toMatchObject({
      totalSessions: 0,
      totalMinutes: 0,
      interruptedSessions: 1,
      allEntries: 1,
    });
  });

  it('validates custom duration inputs strictly', () => {
    expect(validateDurationInput('25', 1, 120, 'Focus')).toEqual({ value: 25, error: null });
    expect(validateDurationInput('25.5', 1, 120, 'Focus').error).toMatch(/whole number/);
    expect(validateDurationInput('1e2', 1, 120, 'Focus').error).toMatch(/whole number/);
    expect(validateDurationInput('-5', 1, 120, 'Focus').error).toMatch(/whole number/);
    expect(validateDurationInput('', 1, 120, 'Focus').error).toMatch(/whole number/);
    expect(validateDurationInput('121', 1, 120, 'Focus').error).toMatch(/1 and 120/);
  });

  it('sanitizes active timers and deduplicates/filters session history', () => {
    expect(sanitizeActiveTimer(null)).toBeNull();
    expect(sanitizeActiveTimer({ on: true, mode: 'bad', total: 1500, left: 1000 })).toBeNull();
    expect(sanitizeActiveTimer({ on: true, mode: 'focus', total: 1500, left: 2000 })).toBeNull();
    const validTimer = sanitizeActiveTimer({
      on: true, mode: 'focus', total: 1500, left: 900, run: true, endsAt: 123456789, sessionId: 'abc',
    });
    expect(validTimer).toMatchObject({ on: true, mode: 'focus', total: 1500, left: 900, run: true, sessionId: 'abc' });

    const history = sanitizeFocusHistory([
      { id: '1', sessionId: 's1', completedAt: '2026-12-25T10:00:00.000Z', date: '2026-12-25', durationMinutes: 10, mode: 'focus' },
      { id: '2', sessionId: 's1', completedAt: '2026-12-25T10:05:00.000Z', date: '2026-12-25', durationMinutes: 10, mode: 'focus' },
      { id: '3', sessionId: 's2', completedAt: '2026-12-26T10:00:00.000Z', date: '2026-12-26', durationMinutes: 25, mode: 'focus', status: 'completed' },
      { id: '4', sessionId: 's3', completedAt: '2026-12-26T11:00:00.000Z', date: '2026-12-26', durationMinutes: 45, mode: 'focus', status: 'interrupted' },
    ]);
    expect(history).toHaveLength(3);
    expect(history[0].status).toBe('completed');
    expect(filterFocusHistory(history, { date: '2026-12-26' })).toHaveLength(2);
    expect(filterFocusHistory(history, { duration: 'short' })).toHaveLength(1);
    expect(filterFocusHistory(history, { duration: 'medium' })).toHaveLength(1);
    expect(filterFocusHistory(history, { duration: 'long' })).toHaveLength(1);
    expect(filterFocusHistory(history, { status: 'interrupted' })).toHaveLength(1);
  });
});

describe('Demo focus history protection', () => {
  const now = new Date(2027, 0, 1, 10);

  function completedTimer() {
    return {
      ...newFocusTimer(25),
      left: 0,
      run: false,
    };
  }

  it('marks focus sessions recorded during demo mode', () => {
    const result = recordFocusSession([], completedTimer(), {
      now,
      dateKey: '2027-01-01',
      demoMode: true,
    });

    expect(result.entry.demoMode).toBe(true);
    expect(result.history[0].demoMode).toBe(true);
    expect(result.timer.recorded).toBe(true);
  });

  it('preserves the demo marker after serialization and sanitization', () => {
    const result = recordFocusSession([], completedTimer(), {
      now,
      dateKey: '2027-01-01',
      demoMode: true,
    });

    const restored = sanitizeFocusHistory(
      JSON.parse(JSON.stringify(result.history))
    );

    expect(restored).toHaveLength(1);
    expect(restored[0].demoMode).toBe(true);
    expect(restored[0].durationMinutes).toBe(25);
  });

  it('does not mark genuine focus sessions as demo activity', () => {
    const result = recordFocusSession([], completedTimer(), {
      now,
      dateKey: '2027-01-01',
      demoMode: false,
    });

    expect(result.entry).not.toHaveProperty('demoMode');

    const restored = sanitizeFocusHistory(result.history);

    expect(restored).toHaveLength(1);
    expect(restored[0]).not.toHaveProperty('demoMode');
  });

  it('preserves backward compatibility with older focus records', () => {
    const history = [{
      id: 'legacy-session',
      completedAt: now.toISOString(),
      date: '2027-01-01',
      durationMinutes: 25,
      mode: 'focus',
    }];

    const restored = sanitizeFocusHistory(history);

    expect(restored).toHaveLength(1);
    expect(restored[0].status).toBe('completed');
    expect(restored[0]).not.toHaveProperty('demoMode');
  });
});