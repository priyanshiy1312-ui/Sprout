// Local-first sync. The last synced copy ("base") shows which side changed or deleted something.
import { loadState, STORAGE_KEY } from './storage.js';

export const SYNC_KEY = 'sprout.sync';
export const BACKUP_KEY = 'sprout.backup';
// Everything else (accessibility settings, running timer, today's check-in) stays on the device.
const FIELDS = ['name', 'subs', 'time', 'tasks', 'recommendationOrder', 'hist', 'completionHistory',
  'occurrenceHistory', 'focusHistory', 'streak', 'subjectColors', 'pomodoro',
  'earnedBadges', 'demoMode', 'energyCheckins', 'weekly', 'workload'];
// These describe one occurrence together, so mixing them from two devices would corrupt a task.
const SCHEDULE = ['done', 'recurrence', 'scheduledFor', 'completedOn', 'nextScheduledFor', 'deadline'];

// Fields the app only creates on first use. Sending them empty lets a sync clear them.
const UNSET = { recommendationOrder: null, energyCheckins: [], weekly: null };

export const pick = state => JSON.parse(JSON.stringify(
  Object.fromEntries(FIELDS.map(field => [field, state[field] ?? UNSET[field]]))));

// A weekly plan's manual changes only make sense with the week they were made for.
const WEEK_PLAN = ['week', 'pins', 'excluded', 'plannedKeys'];

// The database does not keep key order, so compare by value.
export function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => same(a[key], b[key]));
}

const mergeValue = (base, local, remote, preferLocal) =>
  same(local, base) ? remote : same(remote, base) || preferLocal ? local : remote;

function mergeObject(base = {}, local = {}, remote = {}, preferLocal, together = []) {
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const groups = [together.filter(key => keys.has(key)),
    ...[...keys].filter(key => !together.includes(key)).map(key => [key])];
  const merged = {};
  for (const group of groups) {
    const part = source => Object.fromEntries(group.map(key => [key, source?.[key]]));
    Object.assign(merged, mergeValue(part(base), part(local), part(remote), preferLocal));
  }
  return JSON.parse(JSON.stringify(merged));
}

function mergeList(base, local, remote, preferLocal, keyOf, mergeItem = (b, l) => l) {
  const index = list => new Map((list || []).map(item => [String(keyOf(item)), item]));
  const [b, l, r] = [base, local, remote].map(index);
  const merged = new Map();
  for (const key of new Set([...l.keys(), ...r.keys()])) {
    const [was, mine, theirs] = [b.get(key), l.get(key), r.get(key)];
    if (mine !== undefined && theirs !== undefined) {
      merged.set(key, mergeItem(was, mine, theirs, preferLocal));
    } else {
      // Missing on one side: a new item, or a deletion. An edit beats a deletion.
      const only = mine ?? theirs;
      if (was === undefined || !same(only, was)) merged.set(key, only);
    }
  }
  const moved = side => !same([...side.keys()].filter(key => b.has(key)),
    [...b.keys()].filter(key => side.has(key)));
  const [first, second] = moved(l) && (preferLocal || !moved(r)) ? [l, r] : [r, l];
  return [...new Set([...first.keys(), ...second.keys()])]
    .filter(key => merged.has(key)).map(key => merged.get(key));
}

const byText = field => (a, b) => String(a[field] || '').localeCompare(String(b[field] || ''));

export function mergeDocs(base, local, remote, preferLocal) {
  const list = (field, keyOf, mergeItem) =>
    mergeList(base[field], local[field], remote[field], preferLocal, keyOf, mergeItem);
  const object = field => mergeObject(base[field], local[field], remote[field], preferLocal);
  const merged = {};
  for (const field of FIELDS) {
    merged[field] = mergeValue(base[field], local[field], remote[field], preferLocal);
  }
  merged.subs = list('subs', subject => subject);
  merged.tasks = list('tasks', task => task.id,
    (b, l, r, mine) => mergeObject(b, l, r, mine, SCHEDULE));
  merged.hist = list('hist', row => row.k ?? row.d).sort(byText('k')).slice(-7);
  merged.completionHistory = list('completionHistory', row => row.id).sort(byText('at')).slice(-500);
  merged.occurrenceHistory = list('occurrenceHistory', row => row.key).sort(byText('completedOn'));
  merged.focusHistory = list('focusHistory', row => row.id).sort(byText('completedAt'));
  merged.earnedBadges = list('earnedBadges', badge => badge);
  merged.energyCheckins = list('energyCheckins', row => row.k).sort(byText('k')).slice(-29);
  const weekly = mergeObject(base.weekly || {}, local.weekly || {}, remote.weekly || {},
    preferLocal, WEEK_PLAN);
  merged.weekly = Object.keys(weekly).length ? weekly : null;
  merged.workload = {
    dismissed: mergeObject(base.workload?.dismissed, local.workload?.dismissed,
      remote.workload?.dismissed, preferLocal),
    snapshots: mergeList(base.workload?.snapshots, local.workload?.snapshots,
      remote.workload?.snapshots, preferLocal, row => row.date).sort(byText('date')),
  };
  merged.subjectColors = object('subjectColors');
  merged.pomodoro = object('pomodoro');
  return merged;
}

/**
 * remote.read(userId) resolves to {data, version} or null.
 * remote.write(userId, data, version) resolves to false if another device wrote first.
 */
export function createSync({
  storage, remote, defaults, getState, applyState, onStatus = () => {},
  isBusy = () => false, isOnline = () => true, lock = run => run(), now = Date.now,
}) {
  const empty = pick(defaults);
  // Cloud data goes through the same validation as saved data.
  const normalize = doc =>
    pick(loadState({ getItem: () => JSON.stringify(doc) }, defaults));
 const readMeta = () => {
  try {
    return storage ? JSON.parse(storage.getItem(SYNC_KEY)) || {} : {};
  } catch {
    return {};
  }
};

const writeMeta = meta => {
  try {
    if (!storage) return false;
    storage.setItem(SYNC_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
};

const writeStorage = (key, value) => {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};
  let userId = null, timer, failures = 0, queue = Promise.resolve(), lastSeen = pick(getState());

  // If the saved plan was lost, forget the base so the loss is not synced as a mass deletion.
  try {
  if (storage) JSON.parse(storage.getItem(STORAGE_KEY)).tasks.length;
} catch {
  const { base, ...meta } = readMeta();
  if (base) writeMeta(meta);
}
  const otherAccount = () => {
    const owner = readMeta().userId;
    return Boolean(owner && owner !== userId);
  };

  function schedule(delay) {
    clearTimeout(timer);
    if (userId) timer = setTimeout(syncNow, delay);
  }

  async function attempt(user) {
    const row = await remote.read(user);
    if (row && !Array.isArray(row.data?.tasks)) throw new Error('Unreadable cloud data');
    if (user !== userId) return true;
    const meta = readMeta();
    const known = meta.userId === user && meta.base;
    const local = pick(getState());
    if (meta.userId !== user) writeStorage(BACKUP_KEY, JSON.stringify(local));
    const theirs = row && normalize(row.data);
    const editedAt = Math.max(meta.editedAt || 0, row?.data.editedAt || 0);
    const merged = row ? normalize(mergeDocs(known || empty, local, theirs,
      (meta.editedAt || 0) > (row.data.editedAt || 0))) : local;
    if (!row || !same(merged, theirs)) {
      if (!await remote.write(user, { ...merged, editedAt }, row?.version ?? null)) return false;
    }
    if (user !== userId) return true;

    // The person may have kept working while the request was in flight.
    const current = pick(getState());
    const next = same(current, local) ? merged : normalize(mergeDocs(local, current, merged, true));
    let applied = same(next, current);
    if (!applied && !isBusy()) {
      lastSeen = next;
      applied = applyState(next);
    }
    writeMeta({ userId: user, base: applied ? merged : local, editedAt: readMeta().editedAt });
    failures = 0;
    if (!applied) schedule(10000);
    else if (!same(next, merged)) schedule(1500);
    onStatus(applied ? 'synced' : 'waiting');
    return true;
  }

  async function run() {
    const user = userId;
    if (!user) return;
    if (otherAccount()) return onStatus('other-account');
    if (!isOnline()) return onStatus('offline');
    onStatus('syncing');
    try {
      for (let i = 0; i < 3; i++) if (await attempt(user)) return;
      throw new Error('Cloud data kept changing');
    } catch (error) {
      if (user !== userId) return;
      console.warn('Sprout sync failed.', error);
      onStatus(isOnline() ? 'error' : 'offline');
      schedule(Math.min(60000, 5000 * 2 ** failures++));
    }
  }

  function syncNow() {
    clearTimeout(timer);
    queue = queue.then(() => lock(run)).catch(error => console.warn('Sprout sync failed.', error));
    return queue;
  }

  return {
    syncNow,
    setUser(id) {
      if (id === userId) return;
      userId = id;
      failures = 0;
      clearTimeout(timer);
      if (!id) return onStatus('off');
      schedule(0);
    },
    // Call after every local save.
    changed() {
      const doc = pick(getState());
      if (same(doc, lastSeen)) return;
      lastSeen = doc;
      writeMeta({ ...readMeta(), editedAt: now() });
      schedule(1500);
    },
    // Another tab saved, and has already recorded when.
    reloaded() {
      lastSeen = pick(getState());
    },
    // This device holds another account's data: add it to the new account, or drop it.
    async chooseAccountData(keepDevice) {
      if (!userId || !otherAccount()) return;
      writeStorage(BACKUP_KEY, JSON.stringify(pick(getState())));
      if (!keepDevice) {
        lastSeen = empty;
        if (!applyState(empty)) return;
      }
      writeMeta({ userId, base: empty });
      await syncNow();
    },
  };
}
