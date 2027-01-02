import { beforeEach, describe, expect, it } from 'vitest';
import {
  advanceTimer,
  applyTimerDurations,
  formatTime,
  newFocusTimer,
  pauseOrResume,
  recommendedBreakType,
  recordFocusSession,
  resetTimer,
  switchTimerMode,
  syncTimer,
} from '../src/focus-timer.js';
import {
  deleteTask,
  moveTask,
  parseTasks,
  plantStage,
  toggleTask,
  visibleTasks,
} from '../src/planner.js';
import { achievementProgress, weeklyPlanProgress } from '../src/achievements.js';
import { loadState, saveState, STORAGE_KEY } from '../src/storage.js';

const fullDefaults = {
  set: { dys: 0, size: 16, hc: 0, rm: 0, calm: 0, theme: 'auto' },
  pomodoro: {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    customized: false,
    sound: false,
  },
  activeTimer: null,
  name: '',
  subs: [],
  time: 'Morning',
  energy: null,
  tasks: [],
  hist: [],
  completionHistory: [],
  occurrenceHistory: [],
  focusHistory: [],
  subjectColors: {},
  streak: 0,
};

describe('task management edge cases', () => {
  it('handles blank lines, invalid minutes, missing tiny steps, and long prefixes safely', () => {
    const raw = [
      '',
      '   ',
      'Maths:   ',
      'Physics: Read waves | not-a-number',
      'History: Dates | 0',
      'VeryLongSubjectNameExceedingLimit: Review summary | 40 | Open page 1',
    ].join('\n');

    const parsed = parseTasks(raw, () => 10);
    expect(parsed).toEqual([
      {
        id: 11,
        s: 'Physics',
        t: 'Read waves',
        m: 25,
        tiny: 'Start with just 10 minutes: Read waves',
        done: false,
      },
      {
        id: 12,
        s: 'History',
        t: 'Dates',
        m: 25,
        tiny: 'Start with just 10 minutes: Dates',
        done: false,
      },
      {
        id: 13,
        s: 'General',
        t: 'VeryLongSubjectNameExceedingLimit: Review summary',
        m: 40,
        tiny: 'Open page 1',
        done: false,
      },
    ]);
  });

  it('leaves tasks intact when toggling, deleting, or moving missing IDs', () => {
    const items = [
      { id: 1, s: 'Maths', t: 'Task 1', m: 25, tiny: 'Step 1', done: false },
      { id: 2, s: 'CS', t: 'Task 2', m: 15, tiny: 'Step 2', done: true },
    ];
    expect(toggleTask(items, 999, true)).toEqual(items);
    expect(deleteTask(items, 999)).toEqual(items);
    expect(moveTask(items, 999, -1)).toEqual(items);
    expect(visibleTasks(items, 'unknown-energy')).toEqual(items);
    // Original array remains unmutated.
    expect(items[0].done).toBe(false);
    expect(items[1].done).toBe(true);
  });
});

describe('Pomodoro timer lifecycle edge cases', () => {
  it('formats boundary and 100+ minute durations accurately', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(59)).toBe('00:59');
    expect(formatTime(60)).toBe('01:00');
    expect(formatTime(3599)).toBe('59:59');
    expect(formatTime(6000)).toBe('100:00');
  });

  it('transitions cleanly through start, pause, resume, reset, mode switches, and completion', () => {
    const startMs = 1_700_000_000_000;
    const started = newFocusTimer(25, {
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      longBreakInterval: 4,
      nowMs: startMs,
      sessionId: 'life-1',
    });

    const afterTick = advanceTimer(started);
    expect(afterTick).toMatchObject({ left: 1499, run: true });

    const paused = pauseOrResume(afterTick, startMs + 1000);
    expect(paused).toMatchObject({ run: false, endsAt: null });

    const resumed = pauseOrResume(paused, startMs + 10_000);
    expect(resumed.run).toBe(true);
    expect(resumed.endsAt).toBe(startMs + 10_000 + paused.left * 1000);

    const reset = resetTimer(resumed, startMs + 20_000);
    expect(reset).toMatchObject({ left: 1500, total: 1500, run: false, endsAt: null });
    expect(reset.sessionId).not.toBe(started.sessionId);

    // Completing on short break interval recommends short break, then long break at interval multiple.
    expect(recommendedBreakType({ ...started, completedFocus: 3 })).toBe('short');
    expect(recommendedBreakType({ ...started, completedFocus: 4 })).toBe('long');
    expect(recommendedBreakType({ ...started, completedFocus: 8 })).toBe('long');

    const longBreak = switchTimerMode({ ...started, completedFocus: 4 }, undefined, startMs);
    expect(longBreak).toMatchObject({ mode: 'break', breakType: 'long', left: 900, total: 900 });

    const updatedLong = applyTimerDurations(longBreak, {
      focusMinutes: 30, shortBreakMinutes: 7, longBreakMinutes: 20,
    }, startMs);
    expect(updatedLong).toMatchObject({ mode: 'break', breakType: 'long', left: 1200, total: 1200 });

    const shortBreak = switchTimerMode(started, 'shortBreak', startMs);
    const updatedShort = applyTimerDurations(shortBreak, {
      focusMinutes: 30, shortBreakMinutes: 8, longBreakMinutes: 20,
    }, startMs);
    expect(updatedShort).toMatchObject({ mode: 'break', breakType: 'short', left: 480, total: 480 });
  });

  it('handles syncTimer safely when paused, inactive, or missing endsAt', () => {
    const nowMs = 5_000_000;
    const inactive = { on: false, run: false, left: 0 };
    expect(syncTimer(inactive, nowMs)).toEqual(inactive);

    const noEndsAt = { ...newFocusTimer(10), endsAt: null };
    expect(syncTimer(noEndsAt, nowMs).endsAt).toBe(nowMs + 600_000);

    const paused = pauseOrResume(newFocusTimer(10, { nowMs }), nowMs);
    expect(syncTimer(paused, nowMs + 60_000)).toEqual(paused);
  });

  it('records cancelled sessions with fallback dateKey when invalid dateKey is given', () => {
    const now = new Date(2026, 11, 29, 23, 30);
    const partial = { ...newFocusTimer(25, { nowMs: now.getTime(), sessionId: 'c-1' }), left: 1440 };
    const result = recordFocusSession([], partial, { now, dateKey: 'not-a-date', status: 'cancelled' });
    expect(result.entry).toMatchObject({
      sessionId: 'c-1',
      status: 'cancelled',
      date: '2026-12-29',
      elapsedSeconds: 60,
      plannedMinutes: 25,
      durationMinutes: 1,
    });
  });
});

describe('study progress calculations', () => {
  it('computes plant growth stages accurately across boundary and dynamic task changes', () => {
    expect(plantStage([])).toBe(0);
    const four = Array.from({ length: 4 }, (_, i) => ({ id: i + 1, done: false }));
    expect(plantStage(four)).toBe(0);
    expect(plantStage(toggleTask(four, 1, true))).toBe(1);
    expect(plantStage(toggleTask(toggleTask(four, 1, true), 2, true))).toBe(2);
    expect(plantStage(four.map((t, i) => ({ ...t, done: i < 3 })))).toBe(3);
    expect(plantStage(four.map(t => ({ ...t, done: true })))).toBe(4);

    // Deleting the only incomplete task moves progress to complete stage.
    const almostDone = four.map((t, i) => ({ ...t, done: i < 3 }));
    expect(plantStage(deleteTask(almostDone, 4))).toBe(4);

    // Rounding behavior on thirds (1/3 -> 1, 2/3 -> 3).
    const three = [{ id: 1, done: true }, { id: 2, done: false }, { id: 3, done: false }];
    expect(plantStage(three)).toBe(1);
    expect(plantStage(toggleTask(three, 2, true))).toBe(3);
  });

  it('tracks weekly plan and achievement progress accurately', () => {
    const now = new Date('2026-12-29T10:00:00.000Z');
    const history = [
      { id: '1', subject: 'Maths', at: '2026-12-29T09:00:00.000Z' },
      { id: '2', subject: 'Biology', at: '2026-12-28T09:00:00.000Z' },
    ];
    expect(weeklyPlanProgress(history, [], now)).toEqual({ target: 0, progress: 0 });
    expect(weeklyPlanProgress(history, null, now)).toEqual({ target: 0, progress: 0 });
    expect(weeklyPlanProgress(history, ['task:1', 'task:1', 'task:2', 'task:3'], now)).toEqual({ target: 3, progress: 2 });
    expect(weeklyPlanProgress(history, ['task:1', 'task:2'], now)).toEqual({ target: 2, progress: 2 });

    const progress = achievementProgress(history, [], now, ['task:1', 'task:2']);
    expect(Array.isArray(progress)).toBe(true);
    expect(progress.find(item => item.id === 'weekly-goal-achieved')).toMatchObject({
      progress: 2,
      target: 2,
    });
  });
});

describe('JSON state serialization and corrupted storage recovery', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips a full application state snapshot cleanly', () => {
    const snapshot = {
      ...fullDefaults,
      name: 'Sam',
      subs: ['Maths', 'CS'],
      energy: 'okay',
      tasks: [{ id: 1, s: 'Maths', t: 'Revise chapter 3', m: 30, tiny: 'Open book', done: true, priority: 'high', deadline: '2026-12-30' }],
      hist: [{ d: 'Mon', e: 'Okay', n: 3 }],
      pomodoro: { focusMinutes: 40, shortBreakMinutes: 8, longBreakMinutes: 20, longBreakInterval: 3, customized: true, sound: true },
      activeTimer: { on: true, mode: 'focus', breakType: null, total: 2400, left: 1200, run: false, m: 2400, shortBreak: 480, longBreak: 1200, longBreakInterval: 3, completedFocus: 1, recorded: false, sessionId: 's-1', endsAt: null },
      focusHistory: [{ id: 'f-1', sessionId: 's-0', completedAt: '2026-12-29T08:00:00.000Z', date: '2026-12-29', durationMinutes: 40, plannedMinutes: 40, elapsedSeconds: 2400, status: 'completed', mode: 'focus', energy: 'okay' }],
      subjectColors: { maths: '#3d6a50' },
    };
    expect(saveState(localStorage, snapshot, STORAGE_KEY)).toBe(true);
    expect(loadState(localStorage, fullDefaults, STORAGE_KEY)).toEqual(snapshot);
  });

  it('recovers gracefully from malformed JSON and primitive stored values', () => {
    for (const raw of ['{broken', '"text"', '42', 'true', 'null', '[]']) {
      localStorage.setItem(STORAGE_KEY, raw);
      expect(loadState(localStorage, fullDefaults, STORAGE_KEY)).toEqual(fullDefaults);
    }
  });

  it('sanitizes mixed valid and corrupted fields without losing valid records', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      set: 'invalid',
      subjectColors: { Maths: '#3D6A50', Bad: 'not-a-hex', '': '#000000' },
      hist: [{ d: 'Tue', e: 'Great', n: 5 }, { d: 'Wed', e: 'Low', n: 'bad' }, null],
      occurrenceHistory: [
        { key: '1:2026-12-28', taskId: 1, scheduledFor: '2026-12-28', completedOn: '2026-12-28', title: 'Read', subject: 'English' },
        { key: 'bad', taskId: 'x', scheduledFor: '2026-12-28', completedOn: '2026-12-28', title: 'Bad', subject: 'Art' },
      ],
      activeTimer: { on: true, mode: 'invalid', total: 100, left: 50 },
      pomodoro: { focusMinutes: 500, shortBreakMinutes: 0 },
      tasks: [null, 'oops', { id: 2, s: 'CS', t: 'Debug', m: 25, tiny: 'Check logs', done: false, priority: 'urgent' }],
    }));

    const loaded = loadState(localStorage, fullDefaults, STORAGE_KEY);
    expect(loaded.set).toEqual(fullDefaults.set);
    expect(loaded.subjectColors).toEqual({ maths: '#3d6a50' });
    expect(loaded.hist).toEqual([{ d: 'Tue', e: 'Great', n: 5 }]);
    expect(loaded.occurrenceHistory).toHaveLength(1);
    expect(loaded.activeTimer).toBeNull();
    expect(loaded.pomodoro.focusMinutes).toBe(120);
    expect(loaded.pomodoro.shortBreakMinutes).toBe(1);
    expect(loaded.tasks).toHaveLength(1);
    expect(loaded.tasks[0].priority).toBe('medium');
  });
});
