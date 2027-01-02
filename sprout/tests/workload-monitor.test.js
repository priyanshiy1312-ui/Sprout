import { beforeEach, describe, expect, it } from 'vitest';
import {
  WORKLOAD_MAX_SNAPSHOTS,
  analyzeWorkload,
  dismissWorkloadSuggestion,
  normalizeWorkloadState,
  recordDailyWorkload,
  restoreWorkloadSuggestions,
} from '../src/workload-monitor.js';
import { loadState, saveState, STORAGE_KEY } from '../src/storage.js';

const FORBIDDEN_DIAGNOSTIC_TERMS = /\b(burnout|diagnos\w*|disorder|depression|depressed|anxiety|syndrome|clinical|mental illness|therapy|patient|symptom)\b/i;

function makeCompletion(id, dateKey, hour = 10, subject = 'Maths') {
  const [y, m, d] = dateKey.split('-').map(Number);
  return {
    id: String(id),
    subject,
    at: new Date(y, m - 1, d, hour, 0, 0).toISOString(),
    hour,
  };
}

function assertSupportiveCopy(report) {
  for (const item of report.allSuggestions) {
    const combined = `${item.title} ${item.message} ${item.suggestion}`;
    expect(combined).not.toMatch(FORBIDDEN_DIAGNOSTIC_TERMS);
  }
}

describe('workload state sanitization and snapshots', () => {
  beforeEach(() => localStorage.clear());

  it('normalizes invalid workload state and deduplicates/caps snapshots', () => {
    const snapshots = Array.from({ length: 35 }, (_, i) => ({
      date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
      plannedCount: i,
      completedCount: -5,
      plannedMinutes: 50,
      incompleteKeys: ['1', '1', '', 42],
    }));
    snapshots.push({ date: '2026-02-30', plannedCount: 3, completedCount: 1, plannedMinutes: 30, incompleteKeys: [] });

    const normalized = normalizeWorkloadState({
      dismissed: { 'valid-key': '2026-12-20', '': '2026-12-20', bad: 'not-a-date' },
      snapshots,
    });

    expect(normalized.dismissed).toEqual({ 'valid-key': '2026-12-20' });
    expect(normalized.snapshots.length).toBeLessThanOrEqual(WORKLOAD_MAX_SNAPSHOTS);
    expect(normalized.snapshots.every(row => row.date !== '2026-02-30')).toBe(true);
    expect(normalized.snapshots.every(row => row.completedCount >= 0)).toBe(true);
    expect(normalized.snapshots[0].incompleteKeys).toEqual(['1']);
  });

  it('records daily workload without mutating input tasks or existing workload state', () => {
    const tasks = [
      { id: 1, t: 'Read ch 1', s: 'Bio', m: 30, done: true },
      { id: 2, t: 'Problem set', s: 'Maths', m: 45, done: false },
      {
        id: 3, t: 'Future repeat', s: 'CS', m: 20, done: false,
        recurrence: { frequency: 'daily', start: '2026-12-30' }, scheduledFor: '2026-12-30',
      },
    ];
    const initial = { dismissed: {}, snapshots: [] };
    const before = structuredClone({ tasks, initial });

    const next = recordDailyWorkload(initial, tasks, '2026-12-29');

    expect({ tasks, initial }).toEqual(before);
    expect(next.snapshots).toEqual([
      {
        date: '2026-12-29',
        plannedCount: 2,
        completedCount: 1,
        plannedMinutes: 75,
        incompleteKeys: ['2'],
      },
    ]);
  });

  it('persists dismissed recommendations through loadState and saveState', () => {
    const defaults = { set: { theme: 'auto' }, tasks: [], workload: { dismissed: {}, snapshots: [] } };
    let workload = recordDailyWorkload(defaults.workload, [{ id: 1, t: 'A', s: 'CS', m: 25, done: false }], '2026-12-29');
    workload = dismissWorkloadSuggestion(workload, 'duration-total:270', '2026-12-29');

    expect(saveState(localStorage, { ...defaults, workload })).toBe(true);
    const restored = loadState(localStorage, defaults);
    expect(restored.workload.dismissed).toEqual({ 'duration-total:270': '2026-12-29' });
    expect(restored.workload.snapshots).toHaveLength(1);

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ workload: 'invalid' }));
    expect(loadState(localStorage, defaults).workload).toEqual({ dismissed: {}, snapshots: [] });
  });
});

describe('analyzeWorkload', () => {
  const today = '2026-12-29';

  it('stays calm with insufficient history and empty tasks', () => {
    const report = analyzeWorkload({ today });
    expect(report.hasSufficientHistory).toBe(false);
    expect(report.suggestions).toEqual([]);
    expect(report.consistency.status).toBe('insufficient-history');
    expect(report.repeatedlyIncomplete).toEqual([]);
    assertSupportiveCopy(report);
  });

  it('flags low completion ratio across recorded snapshots and never mutates input', () => {
    const input = {
      today,
      tasks: [{ id: 1, t: 'Notes', s: 'History', m: 25, done: false }],
      workload: {
        dismissed: {},
        snapshots: [
          { date: '2026-12-27', plannedCount: 4, completedCount: 1, plannedMinutes: 100, incompleteKeys: ['1'] },
          { date: '2026-12-28', plannedCount: 4, completedCount: 1, plannedMinutes: 100, incompleteKeys: ['1'] },
        ],
      },
    };
    const snapshot = structuredClone(input);

    const report = analyzeWorkload(input);

    expect(input).toEqual(snapshot);
    expect(report.historical.avgCompletionRate).toBeCloseTo(0.25);
    expect(report.suggestions.some(item => item.category === 'workload')).toBe(true);
    expect(report.suggestions.some(item => item.category === 'incomplete')).toBe(true);
    assertSupportiveCopy(report);
  });

  it('ignores undated demo rows when comparing pending backlog against pace', () => {
    const tasks = Array.from({ length: 7 }, (_, i) => ({
      id: i + 1, t: `Task ${i}`, s: 'General', m: 25, done: false,
    }));
    const demoHist = [
      { d: 'Mon', e: 'Okay', n: 1 },
      { d: 'Tue', e: 'Okay', n: 1 },
    ];

    const report = analyzeWorkload({ tasks, hist: demoHist, today, energy: 'okay' });
    expect(report.historical.avgCompletedPerDay).toBeNull();
    expect(report.suggestions.some(item => item.category === 'redistribution')).toBe(false);
  });

  it('detects repeatedly incomplete plain, overdue deadline, and recurring tasks', () => {
    const tasks = [
      { id: 1, t: 'Carryover essay', s: 'English', m: 30, done: false },
      { id: 2, t: 'Past deadline lab', s: 'Physics', m: 25, done: false, deadline: '2026-12-25' },
      {
        id: 3, t: 'Daily flashcards', s: 'Biology', m: 15, done: false,
        recurrence: { frequency: 'daily', start: '2026-12-26' }, scheduledFor: '2026-12-26',
      },
      { id: 4, t: 'Done task', s: 'Maths', m: 20, done: true, deadline: '2026-12-20' },
    ];
    const workload = {
      dismissed: {},
      snapshots: [
        { date: '2026-12-27', plannedCount: 3, completedCount: 0, plannedMinutes: 70, incompleteKeys: ['1'] },
        { date: '2026-12-28', plannedCount: 3, completedCount: 0, plannedMinutes: 70, incompleteKeys: ['1'] },
      ],
    };

    const report = analyzeWorkload({ tasks, workload, today });
    const titles = report.repeatedlyIncomplete.map(item => item.title);
    expect(titles).toContain('Carryover essay');
    expect(titles).toContain('Past deadline lab');
    expect(titles).toContain('Daily flashcards');
    expect(titles).not.toContain('Done task');
    expect(report.suggestions.find(item => item.category === 'incomplete')?.items).toHaveLength(3);
    assertSupportiveCopy(report);
  });

  it('detects excessive daily duration, long blocks, and weekly capacity overflow', () => {
    const heavyDue = [
      { id: 1, t: 'Mock exam', s: 'Maths', m: 120, done: false, deadline: today },
      { id: 2, t: 'Deep revision', s: 'Physics', m: 90, done: false, deadline: today },
    ];
    const dayReport = analyzeWorkload({ tasks: heavyDue, energy: 'okay', today });
    expect(dayReport.suggestions.some(item => item.id.startsWith('duration-deadline:'))).toBe(true);
    expect(dayReport.suggestions.some(item => item.id.startsWith('long-tasks:'))).toBe(true);
    assertSupportiveCopy(dayReport);

    const weekReport = analyzeWorkload({
      tasks: [
        { id: 10, t: 'Big project', s: 'CS', m: 90, done: false },
        { id: 11, t: 'Reading', s: 'History', m: 60, done: false },
      ],
      today,
      weekly: {
        availability: [0, 30, 0, 0, 0, 0, 0],
      },
    });
    expect(weekReport.durationAlerts.weeklyUnscheduledCount).toBeGreaterThan(0);
    expect(weekReport.suggestions.some(item => item.id.startsWith('duration-week:'))).toBe(true);
    assertSupportiveCopy(weekReport);
  });

  it('detects a drop in study consistency and stays supportive', () => {
    const completionHistory = [
      // Previous week (Dec 16 - Dec 22): 6 completions across 4 days
      makeCompletion(1, '2026-12-16'),
      makeCompletion(2, '2026-12-17'),
      makeCompletion(3, '2026-12-18'),
      makeCompletion(4, '2026-12-19'),
      makeCompletion(5, '2026-12-19', 14),
      makeCompletion(6, '2026-12-21'),
      // Recent week (Dec 23 - Dec 29): 1 completion across 1 day
      makeCompletion(7, '2026-12-26'),
    ];
    const report = analyzeWorkload({ completionHistory, today });
    expect(report.consistency.status).toBe('dropped');
    expect(report.suggestions.some(item => item.category === 'consistency')).toBe(true);
    assertSupportiveCopy(report);
  });

  it('detects interrupted focus session patterns and suggests pacing adjustments', () => {
    const focusHistory = [
      { id: 'f1', mode: 'focus', status: 'interrupted', date: '2026-12-28', durationMinutes: 10 },
      { id: 'f2', mode: 'focus', status: 'cancelled', date: '2026-12-28', durationMinutes: 5 },
      { id: 'f3', mode: 'focus', status: 'interrupted', date: '2026-12-29', durationMinutes: 12 },
      { id: 'f4', mode: 'focus', status: 'completed', date: '2026-12-29', durationMinutes: 25 },
    ];
    const report = analyzeWorkload({ focusHistory, today });
    expect(report.consistency.focusInterruptedRatio).toBeCloseTo(0.75);
    expect(report.suggestions.some(item => item.category === 'pacing')).toBe(true);
    assertSupportiveCopy(report);
  });

  it('filters dismissed suggestions and allows restoring them', () => {
    const tasks = [
      { id: 1, t: 'Heavy session', s: 'Maths', m: 120, done: false, deadline: today },
    ];
    const first = analyzeWorkload({ tasks, energy: 'low', today });
    expect(first.suggestions.length).toBeGreaterThanOrEqual(2);

    const dismissedId = first.suggestions[0].id;
    const workload = dismissWorkloadSuggestion(null, dismissedId, today);
    const afterDismiss = analyzeWorkload({ tasks, energy: 'low', workload, today });
    expect(afterDismiss.suggestions.some(item => item.id === dismissedId)).toBe(false);
    expect(afterDismiss.dismissedCount).toBe(1);

    const restored = analyzeWorkload({
      tasks,
      energy: 'low',
      workload: restoreWorkloadSuggestions(workload),
      today,
    });
    expect(restored.suggestions).toHaveLength(first.suggestions.length);
  });
});
