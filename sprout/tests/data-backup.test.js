import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  createStudyBackup,
  importStudyBackup, historyCsv,
  validateStudyBackup,
} from '../src/data-backup.js';
import { loadState, STORAGE_KEY } from '../src/storage.js';

const defaults = {
  set: { dys: 0, size: 16, hc: 0, rm: 0, calm: 0, theme: 'auto' },
  pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakInterval: 4, customized: false, sound: false },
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
  earnedBadges: [],
  demoMode: false,
  workload: { dismissed: {}, snapshots: [] },
  streak: 0,
  subjectColors: {},
};

function sampleState() {
  return {
    ...defaults,
    name: 'Anjali',
    subs: ['Algorithms', 'DBMS'],
    time: 'Morning',
    energy: 'okay',
    streak: 4,
    tasks: [
      { id: 101, s: 'Algorithms', t: 'Revise DP', m: 25, tiny: 'Open notes', done: false, priority: 'high' },
    ],
    hist: [{ e: 'Okay', d: 'Mon', n: 3 }],
    subjectColors: { algorithms: '#2563eb' },
  };
}

describe('study data backup export & import validation (#48)', () => {
  beforeEach(() => localStorage.clear());

  it('exports a versioned backup and imports it cleanly round-trip', () => {
    const backup = createStudyBackup(sampleState(), new Date('2026-12-30T10:00:00.000Z'));
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.exportedAt).toBe('2026-12-30T10:00:00.000Z');
    expect(backup.data.activeTimer).toBeNull();

    const result = importStudyBackup(localStorage, JSON.stringify(backup), defaults);
    expect(result.ok).toBe(true);
    expect(result.data.name).toBe('Anjali');
    expect(result.data.tasks).toHaveLength(1);
    expect(result.data.tasks[0].t).toBe('Revise DP');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).name).toBe('Anjali');
  });

  it('rejects malformed JSON and preserves existing storage untouched', () => {
    const existing = JSON.stringify({ name: 'KeepMe', tasks: [{ id: 1, t: 'Existing' }] });
    localStorage.setItem(STORAGE_KEY, existing);
    const setSpy = vi.spyOn(Storage.prototype, 'setItem');

    const bad = importStudyBackup(localStorage, '{not valid json', defaults);
    expect(bad.ok).toBe(false);
    expect(bad.errors[0]).toMatch(/valid JSON/i);
    expect(setSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(existing);
    setSpy.mockRestore();
  });

  it('rejects unsupported backup versions and wrong formats', () => {
    const backup = createStudyBackup(sampleState());
    for (const version of [0, 2, 99, '1', null, undefined]) {
      const res = validateStudyBackup(JSON.stringify({ ...backup, version }), defaults);
      expect(res.ok).toBe(false);
      expect(res.errors.some(err => /Unsupported backup version/i.test(err))).toBe(true);
    }
    const wrongFormat = validateStudyBackup(JSON.stringify({ ...backup, format: 'other-app' }), defaults);
    expect(wrongFormat.ok).toBe(false);
    expect(wrongFormat.errors.some(err => /Unsupported backup format/i.test(err))).toBe(true);
  });

  it('rejects missing required fields and invalid field types', () => {
    const invalid = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      data: {
        name: 123,
        subs: ['Math', ''],
        time: 'Midnight',
        energy: 'super',
        streak: -3,
        tasks: [{ id: null, t: '', s: 42, m: -5, done: 'yes' }],
        hist: [{ e: '', d: 5, n: -1 }],
        set: { size: 99, theme: 'neon', dys: 'maybe' },
        subjectColors: { math: 'red' },
      },
    };

    const res = validateStudyBackup(JSON.stringify(invalid), defaults);
    expect(res.ok).toBe(false);
    expect(res.errors.some(e => e.includes('name'))).toBe(true);
    expect(res.errors.some(e => e.includes('subs[1]'))).toBe(true);
    expect(res.errors.some(e => e.includes('time'))).toBe(true);
    expect(res.errors.some(e => e.includes('energy'))).toBe(true);
    expect(res.errors.some(e => e.includes('streak'))).toBe(true);
    expect(res.errors.some(e => e.includes('tasks[0]'))).toBe(true);
    expect(res.errors.some(e => e.includes('hist[0]'))).toBe(true);
    expect(res.errors.some(e => e.includes('set.size'))).toBe(true);
    expect(res.errors.some(e => e.includes('subjectColors'))).toBe(true);
  });

  it('rejects backups missing required top-level data keys or containing prototype-pollution keys', () => {
    const missing = validateStudyBackup(
      JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, data: {} }),
      defaults,
    );
    expect(missing.ok).toBe(false);
    expect(missing.errors.some(e => e.includes('Missing required field'))).toBe(true);

    const polluted = '{"format":"sprout-study-backup","version":1,"data":{"__proto__":{"polluted":true},"name":"","subs":[],"time":"Morning","tasks":[],"hist":[],"set":{}}}';
    const pollutedRes = validateStudyBackup(polluted, defaults);
    expect(pollutedRes.ok).toBe(false);
    expect(pollutedRes.errors[0]).toMatch(/disallowed/i);
  });

  it('returns an error when storage write fails without throwing', () => {
    const backup = createStudyBackup(sampleState());
    const broken = {
      getItem: () => null,
      setItem: vi.fn(() => { throw new Error('QuotaExceededError'); }),
    };
    const res = importStudyBackup(broken, JSON.stringify(backup), defaults);
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toMatch(/storage is unavailable or full/i);
  });

  const day = '2026-12-28';
  const repeat = { key: '101:' + day, taskId: 101, title: 'Review', subject: 'Algorithms', scheduledFor: day, completedOn: day };
  const activity = { id: repeat.key, subject: repeat.subject, at: day + 'T11:00:00.000Z', hour: 11 };

  it('restores planning, recurring history, focus and preferences through storage', () => {
    const state = {
      ...sampleState(), energyDate: day, energyCheckins: [{ k: day, e: 'okay' }],
      tasks: [{ ...sampleState().tasks[0], done: true, recurrence: { frequency: 'daily', start: day },
        scheduledFor: day, completedOn: day, nextScheduledFor: '2026-12-29', notes: 'Notes' }],
      recommendationOrder: [repeat.key], breakReminder: { after: 35, sessionId: 'temporary' },
      weekly: { week: day, availability: Array(7).fill(45), pins: [{ key: 'occ:' + repeat.key, date: day }],
        energyPreferences: Array(7).fill('auto'), subjectPriorities: [['Algorithms', 'high']],
        excluded: [], plannedKeys: ['occ:' + repeat.key] },
      completionHistory: [activity], occurrenceHistory: [repeat], earnedBadges: ['weekly-goal-achieved'],
      focusHistory: [{ id: 'f', date: day, completedAt: activity.at, mode: 'focus', durationMinutes: 25 }],
      apiKey: 'private',
    };
    const raw = JSON.stringify(createStudyBackup(state));
    expect(raw).not.toMatch(/private|temporary/);
    expect(importStudyBackup(localStorage, raw, defaults).ok).toBe(true);
    const restored = loadState(localStorage, defaults);
    for (const key of ['tasks', 'weekly', 'energyDate', 'energyCheckins', 'recommendationOrder',
      'completionHistory', 'occurrenceHistory', 'focusHistory', 'earnedBadges', 'set']) {
      expect(restored[key], key).toMatchObject(state[key]);
    }
    expect(restored.breakReminder).toEqual({ after: 35 });
  });

  it('escapes spreadsheet cells, deduplicates occurrences and keeps missing facts blank', () => {
    const csv = historyCsv({
      tasks: [{ id: 2, t: '  =1,"x"\nnext' }],
      completionHistory: [activity, { ...activity, id: '2' }, { ...activity, id: '9', subject: '\t@cmd' }],
      occurrenceHistory: [repeat, repeat, { ...repeat, key: '101:2026-12-27', scheduledFor: '2026-12-27' }],
    });
    expect(csv).toContain("\"'  =1,\"\"x\"\"\nnext\"");
    expect(csv).toContain("\"9\",\"\",\"'\t@cmd\"");
    expect(csv.match(/"Review"/g)).toHaveLength(2);
    expect(csv).toContain('"2026-12-27","2026-12-28",""');
    expect(csv).toContain(activity.at);
  });

  it('round trips demo tasks with no explicit duration', () => {
    const state = sampleState();
    delete state.tasks[0].m;
    expect(validateStudyBackup(createStudyBackup(state)).ok).toBe(true);
  });

  it.each([
    { weekly: { week: day, availability: [20] } },
    { energyCheckins: [{ k: '2026-02-30', e: 'okay' }] },
    { occurrenceHistory: [repeat, repeat] },
    { completionHistory: [null] },
    { focusHistory: [{}] },
    { tasks: [...sampleState().tasks, ...sampleState().tasks] },
    { hist: [{ d: '<img>', e: 'Great', n: 2 }] },
  ])('rejects malformed study records before confirmation %#', change => {
    const backup = createStudyBackup(sampleState());
    Object.assign(backup.data, change);
    const confirm = vi.fn();
    const result = importStudyBackup(localStorage, backup, defaults, STORAGE_KEY, confirm);
    expect(result.ok).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('rolls back an unverifiable write', () => {
    let value = 'original';
    const storage = { getItem: () => value === 'original' ? value : 'wrong',
      setItem: (_, next) => { value = next; } };
    expect(importStudyBackup(storage, createStudyBackup(sampleState()), defaults).ok).toBe(false);
    expect(value).toBe('original');
  });
});
