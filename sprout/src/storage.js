import { calendar, nextOccurrence, occurrenceKey, taskDeadline } from './recurrence.js';
import { cleanOrder, taskPriority } from './prioritization.js';
import { normalizePomodoroSettings, sanitizeActiveTimer, sanitizeFocusHistory } from './focus-timer.js';

export const STORAGE_KEY = 'sprout.v1';

export function loadState(storage, defaults, key = STORAGE_KEY) {
  try {
    const restored = JSON.parse(storage.getItem(key) || '{}');
    if (!restored || typeof restored !== 'object' || Array.isArray(restored)) {
      return structuredClone(defaults);
    }
    for (const field of ['tasks', 'hist', 'completionHistory', 'occurrenceHistory']) {
      if (!Array.isArray(defaults[field])) continue;
      restored[field] = Array.isArray(restored[field])
        ? restored[field].filter(item => item && typeof item === 'object' && !Array.isArray(item))
        : defaults[field];
    }
    if (Array.isArray(restored.hist)) {
      restored.hist = restored.hist.filter(row => typeof row.e === 'string' &&
        typeof row.d === 'string' && Number.isFinite(row.n));
    }
    const records = new Map();
    if (Array.isArray(restored.occurrenceHistory)) {
      for (const row of restored.occurrenceHistory) {
        if (Number.isSafeInteger(row?.taskId) && calendar(row.scheduledFor) && calendar(row.completedOn) &&
            row.completedOn >= row.scheduledFor && row.key === row.taskId + ':' + row.scheduledFor &&
            typeof row.title === 'string' && typeof row.subject === 'string' && !records.has(row.key))
          records.set(row.key, row);
      }
      restored.occurrenceHistory = [...records.values()];
    }
    for (const task of restored.tasks || []) {
      if ('priority' in task) task.priority = taskPriority(task);
      if ('deadline' in task) task.deadline = taskDeadline(task);
      const id = occurrenceKey(task);
      if (!task.done || !id) continue;
      // A missing date must not default to the scheduled day for a late completion.
      const completedOn = records.get(id)?.completedOn ?? task.completedOn;
      const next = calendar(completedOn) && nextOccurrence(task.recurrence, task.scheduledFor, completedOn);
      if (next) {
        task.completedOn = completedOn;
        task.nextScheduledFor = next;
      } else {
        task.done = false;
        delete task.completedOn;
        delete task.nextScheduledFor;
        if (Array.isArray(restored.completionHistory))
          restored.completionHistory = restored.completionHistory.filter(entry => entry.id !== id);
      }
    }
    if ('recommendationOrder' in restored)
      restored.recommendationOrder = cleanOrder(restored.tasks || [], restored.recommendationOrder);
    if ('focusHistory' in defaults || 'focusHistory' in restored)
      restored.focusHistory = sanitizeFocusHistory(restored.focusHistory);
    if ('activeTimer' in defaults || 'activeTimer' in restored)
      restored.activeTimer = sanitizeActiveTimer(restored.activeTimer);
    const settings = restored.set && typeof restored.set === 'object' && !Array.isArray(restored.set)
      ? restored.set : {};
    const merged = { ...defaults, ...restored, set: { ...defaults.set, ...settings } };
    if ('pomodoro' in defaults || 'pomodoro' in restored)
      merged.pomodoro = normalizePomodoroSettings(restored.pomodoro, defaults.pomodoro);
    return merged;
  } catch {
    return structuredClone(defaults);
  }
}

export function saveState(storage, state, key = STORAGE_KEY) {
  try {
    storage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
