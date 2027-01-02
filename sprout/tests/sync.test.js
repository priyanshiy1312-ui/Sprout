import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_KEY, SYNC_KEY, createSync, mergeDocs, pick, same } from '../src/sync.js';
import { loadState, saveState, STORAGE_KEY } from '../src/storage.js';

const defaults = {
  set: { theme: 'auto' }, name: '', subs: [], time: 'Morning', energy: null, tasks: [], hist: [],
  completionHistory: [], occurrenceHistory: [], focusHistory: [], streak: 0, subjectColors: {},
  earnedBadges: [], demoMode: false, energyCheckins: [], weekly: null,
  workload: { dismissed: {}, snapshots: [] },
};
const task = (id, extra) => ({ id, t: 'Task ' + id, s: 'General', done: false, ...extra });
const titles = doc => doc.tasks.map(item => item.t);

function memory() {
  const items = new Map();
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
  };
}

function cloud() {
  const rows = new Map();
  return {
    rows,
    read: vi.fn(async user => structuredClone(rows.get(user) ?? null)),
    write: vi.fn(async (user, data, version) => {
      if ((rows.get(user)?.version ?? null) !== version) return false;
      rows.set(user, { data: structuredClone(data), version: (version ?? 0) + 1 });
      return true;
    }),
  };
}

let clock = 0;
function device(remote, { storage = memory(), ...options } = {}) {
  const self = { storage, status: [], busy: false, online: true };
  self.state = loadState(storage, defaults);
  self.sync = createSync({
    storage, remote, defaults,
    getState: () => self.state,
    applyState: doc => {
      self.state = { ...self.state, ...doc };
      return saveState(storage, self.state);
    },
    onStatus: status => self.status.push(status),
    isBusy: () => self.busy,
    isOnline: () => self.online,
    now: () => ++clock,
    ...options,
  });
  self.edit = change => {
    change(self.state);
    saveState(storage, self.state);
    self.sync.changed();
  };
  self.signIn = async (user = 'ana') => {
    self.sync.setUser(user);
    await self.sync.syncNow();
  };
  return self;
}

beforeEach(() => {
  clock = 0;
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.useRealTimers());

describe('mergeDocs', () => {
  const doc = extra => ({ ...pick(defaults), ...extra });
  const merge = (base, local, remote, preferLocal = true) =>
    mergeDocs(doc(base), doc(local), doc(remote), preferLocal);

  it('keeps additions from both sides', () => {
    expect(titles(merge({}, { tasks: [task(1)] }, { tasks: [task(2)] }))).toEqual(['Task 2', 'Task 1']);
  });

  it('keeps a deletion, but not over an edit', () => {
    const tasks = [task(1), task(2)];
    expect(titles(merge({ tasks }, { tasks: [task(2)] }, { tasks }))).toEqual(['Task 2']);
    const edited = [task(1, { t: 'Edited' }), task(2)];
    expect(titles(merge({ tasks }, { tasks: [task(2)] }, { tasks: edited }))).toContain('Edited');
  });

  it('combines edits to different parts of one task', () => {
    const [merged] = merge({ tasks: [task(1)] }, { tasks: [task(1, { done: true })] },
      { tasks: [task(1, { t: 'Renamed' })] }).tasks;
    expect(merged).toMatchObject({ t: 'Renamed', done: true });
  });

  it('gives the same field to the latest editor', () => {
    const sides = [{ tasks: [task(1)] }, { tasks: [task(1, { t: 'Mine' })] },
      { tasks: [task(1, { t: 'Theirs' })] }];
    expect(titles(merge(...sides, true))).toEqual(['Mine']);
    expect(titles(merge(...sides, false))).toEqual(['Theirs']);
  });

  it('never mixes two schedules for one task', () => {
    const repeat = { recurrence: { frequency: 'daily' }, scheduledFor: '2026-12-01' };
    const done = { ...repeat, done: true, completedOn: '2026-12-01', nextScheduledFor: '2026-12-02' };
    const [merged] = merge({ tasks: [task(1, repeat)] }, { tasks: [task(1, done)] },
      { tasks: [task(1, { ...repeat, scheduledFor: '2026-12-05' })] }, false).tasks;
    expect(merged.done).toBe(false);
    expect(merged.scheduledFor).toBe('2026-12-05');
    expect(merged).not.toHaveProperty('completedOn');
  });

  it('keeps a manual reorder', () => {
    const tasks = [task(1), task(2)];
    expect(titles(merge({ tasks }, { tasks: [task(2), task(1)] }, { tasks: [...tasks, task(3)] })))
      .toEqual(['Task 2', 'Task 1', 'Task 3']);
  });

  it('keeps badges and check-ins from both sides', () => {
    const merged = merge({}, { earnedBadges: ['a'], energyCheckins: [{ k: '2026-12-02', e: 'low' }] },
      { earnedBadges: ['b'], energyCheckins: [{ k: '2026-12-01', e: 'great' }] });
    expect(merged.earnedBadges).toEqual(['b', 'a']);
    expect(merged.energyCheckins.map(row => row.k)).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('keeps a weekly plan’s manual changes with their own week', () => {
    const week = (monday, extra) => ({ week: monday, pins: [], excluded: [], plannedKeys: [], ...extra });
    const base = { weekly: week('2026-12-21', { availability: [60] }) };
    const mine = { weekly: week('2026-12-21', { availability: [90] }) };
    const theirs = { weekly: week('2026-12-28', { availability: [60], pins: [{ key: '1' }] }) };
    expect(merge(base, mine, theirs).weekly)
      .toEqual(week('2026-12-28', { availability: [90], pins: [{ key: '1' }] }));
  });

  it('keeps workload history and dismissed suggestions from both sides', () => {
    const side = (key, date) => ({ workload: { dismissed: { [key]: date }, snapshots: [{ date }] } });
    const { workload } = merge({}, side('a', '2026-12-02'), side('b', '2026-12-01'));
    expect(workload.dismissed).toEqual({ a: '2026-12-02', b: '2026-12-01' });
    expect(workload.snapshots.map(row => row.date)).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('ignores key order when comparing', () => {
    expect(same({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 })).toBe(true);
    expect(same({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  });
});

describe('createSync', () => {
  it('uploads existing local data and gives it to a second device', async () => {
    const remote = cloud();
    const laptop = device(remote);
    laptop.edit(state => { state.name = 'Ana'; state.tasks = [task(1)]; state.set = { theme: 'dark' }; });
    await laptop.signIn();
    const phone = device(remote);
    await phone.signIn();
    expect(phone.state.name).toBe('Ana');
    expect(titles(phone.state)).toEqual(['Task 1']);
    expect(phone.state.set.theme).toBe('auto');
    expect(remote.rows.get('ana').data).not.toHaveProperty('set');
    expect(phone.status.at(-1)).toBe('synced');
  });

  it('keeps both devices’ data on first sign-in and backs up the local copy', async () => {
    const remote = cloud();
    const laptop = device(remote);
    laptop.edit(state => { state.tasks = [task(1)]; });
    await laptop.signIn();
    const phone = device(remote);
    phone.edit(state => { state.tasks = [task(2)]; });
    await phone.signIn();
    await laptop.sync.syncNow();
    expect(titles(phone.state)).toEqual(['Task 1', 'Task 2']);
    expect(titles(laptop.state)).toEqual(['Task 1', 'Task 2']);
    expect(titles(JSON.parse(phone.storage.getItem(BACKUP_KEY)))).toEqual(['Task 2']);
  });

  it('syncs deletions, including ones made before a reload', async () => {
    const remote = cloud();
    const laptop = device(remote);
    laptop.edit(state => { state.tasks = [task(1), task(2)]; });
    await laptop.signIn();
    laptop.sync.setUser(null);
    laptop.edit(state => { state.tasks = [task(2)]; });
    const reloaded = device(remote, { storage: laptop.storage });
    await reloaded.signIn();
    expect(titles(remote.rows.get('ana').data)).toEqual(['Task 2']);
  });

  it('does not treat a lost local plan as deleting everything', async () => {
    const remote = cloud();
    const laptop = device(remote);
    laptop.edit(state => { state.tasks = [task(1)]; });
    await laptop.signIn();
    laptop.storage.setItem(STORAGE_KEY, 'broken');
    const reloaded = device(remote, { storage: laptop.storage });
    await reloaded.signIn();
    expect(titles(reloaded.state)).toEqual(['Task 1']);
    expect(titles(remote.rows.get('ana').data)).toEqual(['Task 1']);
  });

  it('waits while offline, then sends the changes', async () => {
    const remote = cloud();
    const laptop = device(remote);
    laptop.online = false;
    laptop.edit(state => { state.tasks = [task(1)]; });
    await laptop.signIn();
    expect(laptop.status.at(-1)).toBe('offline');
    expect(remote.read).not.toHaveBeenCalled();
    laptop.online = true;
    await laptop.sync.syncNow();
    expect(titles(remote.rows.get('ana').data)).toEqual(['Task 1']);
  });

  it('reports an error, keeps local data and retries by itself', async () => {
    const remote = cloud();
    remote.read.mockRejectedValueOnce(new Error('503'));
    const laptop = device(remote);
    laptop.edit(state => { state.tasks = [task(1)]; });
    await laptop.signIn();
    expect(laptop.status.at(-1)).toBe('error');
    expect(titles(laptop.state)).toEqual(['Task 1']);
    await vi.advanceTimersByTimeAsync(5000);
    expect(laptop.status.at(-1)).toBe('synced');
  });

  it('refuses unreadable cloud data', async () => {
    const remote = cloud();
    remote.rows.set('ana', { data: { nonsense: true }, version: 1 });
    const laptop = device(remote);
    laptop.edit(state => { state.tasks = [task(1)]; });
    await laptop.signIn();
    expect(laptop.status.at(-1)).toBe('error');
    expect(titles(laptop.state)).toEqual(['Task 1']);
    expect(remote.write).not.toHaveBeenCalled();
  });

  it('merges again when another device writes first', async () => {
    const remote = cloud();
    const laptop = device(remote);
    await laptop.signIn();
    laptop.edit(state => { state.tasks = [task(1)]; });
    remote.write.mockImplementationOnce(async () => {
      const row = remote.rows.get('ana');
      remote.rows.set('ana', { data: { ...row.data, tasks: [task(2)] }, version: row.version + 1 });
      return false;
    });
    await laptop.sync.syncNow();
    expect(titles(remote.rows.get('ana').data)).toEqual(['Task 2', 'Task 1']);
    expect(titles(laptop.state)).toEqual(['Task 2', 'Task 1']);
  });

  it('keeps edits made while a request is in flight', async () => {
    const remote = cloud();
    const laptop = device(remote);
    await laptop.signIn();
    const write = remote.write.getMockImplementation();
    remote.write.mockImplementationOnce(async (...args) => {
      laptop.edit(state => { state.tasks = [...state.tasks, task(2)]; });
      return write(...args);
    });
    laptop.edit(state => { state.tasks = [task(1)]; });
    await laptop.sync.syncNow();
    expect(titles(laptop.state)).toEqual(['Task 1', 'Task 2']);
    await vi.advanceTimersByTimeAsync(1500);
    expect(titles(remote.rows.get('ana').data)).toEqual(['Task 1', 'Task 2']);
  });

  it('does not redraw over a draft, and applies the change afterwards', async () => {
    const remote = cloud();
    const laptop = device(remote);
    const phone = device(remote);
    await laptop.signIn();
    await phone.signIn();
    laptop.edit(state => { state.tasks = [task(1)]; });
    await laptop.sync.syncNow();
    phone.busy = true;
    await phone.sync.syncNow();
    expect(phone.state.tasks).toEqual([]);
    expect(phone.status.at(-1)).toBe('waiting');
    phone.busy = false;
    await vi.advanceTimersByTimeAsync(10000);
    expect(titles(phone.state)).toEqual(['Task 1']);
    expect(titles(remote.rows.get('ana').data)).toEqual(['Task 1']);
  });

  it.each([[true, ['Ben’s', 'Ana’s']], [false, ['Ben’s']]])(
    'asks before moving data to another account (keep: %s)', async (keep, expected) => {
      const remote = cloud();
      const ben = device(remote);
      ben.edit(state => { state.tasks = [task(2, { t: 'Ben’s' })]; });
      await ben.signIn('ben');
      const shared = device(remote);
      shared.edit(state => { state.tasks = [task(1, { t: 'Ana’s' })]; });
      await shared.signIn('ana');
      await shared.signIn('ben');
      expect(shared.status.at(-1)).toBe('other-account');
      expect(titles(remote.rows.get('ben').data)).toEqual(['Ben’s']);
      await shared.sync.chooseAccountData(keep);
      expect(titles(shared.state)).toEqual(expected);
      expect(titles(remote.rows.get('ben').data)).toEqual(expected);
      expect(JSON.parse(shared.storage.getItem(SYNC_KEY)).userId).toBe('ben');
    });

  it('does nothing while signed out', async () => {
    const remote = cloud();
    const laptop = device(remote);
    laptop.edit(state => { state.tasks = [task(1)]; });
    await vi.advanceTimersByTimeAsync(60000);
    expect(remote.read).not.toHaveBeenCalled();
  });
  it('continues syncing when browser storage is unavailable', async () => {
  const remote = cloud();
  const laptop = device(remote, { storage: null });

  laptop.edit(state => { state.tasks = [task(1)]; });

  await expect(laptop.signIn()).resolves.toBeUndefined();

  expect(remote.write).toHaveBeenCalled();
});
it('continues syncing when browser storage quota is exceeded', async () => {
  const remote = cloud();
  const brokenStorage = {
    getItem: () => null,
    setItem: () => {
      throw Object.assign(new Error('Storage full'), {
        name: 'QuotaExceededError',
      });
    },
  };

  const laptop = device(remote, { storage: brokenStorage });
  laptop.edit(state => { state.tasks = [task(1)]; });

  await expect(laptop.signIn()).resolves.toBeUndefined();
  expect(remote.write).toHaveBeenCalled();
});
});
