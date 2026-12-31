import { calendar, occurrenceKey } from './recurrence.js';
import { normalizeReminder } from './break-reminder.js';
import { STORAGE_KEY, saveState } from './storage.js';
import { normalizeEarnedBadges } from './achievements.js';
import { normalizePomodoroSettings, sanitizeFocusHistory } from './focus-timer.js';
import { normalizeWorkloadState } from './workload-monitor.js';

export const BACKUP_FORMAT = 'sprout-study-backup';
export const BACKUP_VERSION = 1;
export const SUPPORTED_BACKUP_VERSIONS = Object.freeze([1]);
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

const REQUIRED_DATA_FIELDS = ['name', 'subs', 'time', 'tasks', 'hist', 'set'];
const ALLOWED_TIMES = new Set(['Morning', 'Afternoon', 'Evening']);
const ALLOWED_ENERGIES = new Set(['low', 'okay', 'great']);
const ALLOWED_THEMES = new Set(['auto', 'light', 'dark']);
const ALLOWED_PRIORITIES = new Set(['low', 'medium', 'high']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasForbiddenKey(value, seen = new Set()) {
  if (!value || typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some(item => hasForbiddenKey(item, seen));
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenKey(value[key], seen)) return true;
  }
  return false;
}

function isBinaryFlag(value) {
  return value === 0 || value === 1 || typeof value === 'boolean';
}

function validateTask(task, index, errors) {
  const prefix = `tasks[${index}]`;
  if (!isPlainObject(task)) {
    errors.push(`${prefix} must be an object.`);
    return;
  }
  if (!(typeof task.id === 'number' && Number.isSafeInteger(task.id)) &&
      !(typeof task.id === 'string' && task.id.trim().length > 0)) {
    errors.push(`${prefix}.id must be a safe integer or non-empty string.`);
  }
  if (typeof task.t !== 'string' || task.t.trim().length === 0) {
    errors.push(`${prefix}.t (task title) must be a non-empty string.`);
  }
  if (typeof task.s !== 'string') {
    errors.push(`${prefix}.s (subject) must be a string.`);
  }
  if (typeof task.m !== 'number' || !Number.isFinite(task.m) || task.m < 1 || task.m > 600) {
    errors.push(`${prefix}.m (minutes) must be a finite number between 1 and 600.`);
  }
  if (typeof task.done !== 'boolean') {
    errors.push(`${prefix}.done must be a boolean.`);
  }
  if (task.tiny !== undefined && typeof task.tiny !== 'string') {
    errors.push(`${prefix}.tiny must be a string when provided.`);
  }
  if (task.recurrence != null && !occurrenceKey(task)) errors.push(prefix + ' has an invalid schedule.');
  if (task.notes !== undefined && typeof task.notes !== 'string') errors.push(prefix + '.notes must be text.');
  if (task.note !== undefined && typeof task.note !== 'string') {
    errors.push(`${prefix}.note must be a string when provided.`);
  }
  if (task.priority !== undefined && task.priority !== null && !ALLOWED_PRIORITIES.has(task.priority)) {
    errors.push(`${prefix}.priority must be one of: low, medium, high.`);
  }
  if (task.deadline !== undefined && task.deadline !== null &&
      (typeof task.deadline !== 'string' || !calendar(task.deadline))) {
    errors.push(`${prefix}.deadline must be a YYYY-MM-DD date string or null.`);
  }
  if (task.scheduledFor !== undefined && task.scheduledFor !== null &&
      (typeof task.scheduledFor !== 'string' || !calendar(task.scheduledFor))) {
    errors.push(`${prefix}.scheduledFor must be a YYYY-MM-DD date string or null.`);
  }
  if (task.completedOn !== undefined && task.completedOn !== null &&
      (typeof task.completedOn !== 'string' || !calendar(task.completedOn))) {
    errors.push(`${prefix}.completedOn must be a YYYY-MM-DD date string or null.`);
  }
}

function validateHistoryRow(row, index, errors) {
  const prefix = `hist[${index}]`;
  if (!isPlainObject(row)) {
    errors.push(`${prefix} must be an object.`);
    return;
  }
  if (!['Low', 'Okay', 'Great'].includes(row.e)) {
    errors.push(`${prefix}.e must be Low, Okay or Great.`);
  }
  if (!['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(row.d)) {
    errors.push(`${prefix}.d must be a weekday abbreviation.`);
  }
  if (typeof row.n !== 'number' || !Number.isFinite(row.n) || row.n < 0) {
    errors.push(`${prefix}.n must be a non-negative finite number.`);
  }
}

function validateSettings(settings, errors) {
  if (!isPlainObject(settings)) {
    errors.push('set must be an object.');
    return;
  }
  for (const flag of ['dys', 'hc', 'rm', 'calm']) {
    if (flag in settings && !isBinaryFlag(settings[flag])) {
      errors.push(`set.${flag} must be 0, 1, or a boolean.`);
    }
  }
  if ('size' in settings &&
      (typeof settings.size !== 'number' || !Number.isFinite(settings.size) || settings.size < 12 || settings.size > 32)) {
    errors.push('set.size must be a number between 12 and 32.');
  }
  if ('theme' in settings && !ALLOWED_THEMES.has(settings.theme)) {
    errors.push('set.theme must be one of: auto, light, dark.');
  }
}

// These fields are absent from older version 1 backups. Keep live timer state local.
function planningData(state) {
  return {
    energyDate: state.energyDate ?? null,
    energyCheckins: structuredClone(state.energyCheckins ?? []),
    recommendationOrder: structuredClone(state.recommendationOrder ?? null),
    weekly: structuredClone(state.weekly ?? null),
    breakReminder: { after: normalizeReminder(state.breakReminder).after },
  };
}

function validWeek(week) {
  const seven = (values, valid) => Array.isArray(values) && values.length === 7 && values.every(valid);
  return isPlainObject(week) && calendar(week.week) &&
    seven(week.availability, n => Number.isInteger(n) && n >= 0 && n <= 1440) &&
    (!('energyPreferences' in week) || seven(week.energyPreferences, e => e === 'auto' || ALLOWED_ENERGIES.has(e))) &&
    (!('subjectPriorities' in week) || (Array.isArray(week.subjectPriorities) && week.subjectPriorities.every(pair =>
      Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string' && ALLOWED_PRIORITIES.has(pair[1])))) &&
    (!('pins' in week) || (Array.isArray(week.pins) && week.pins.every(p => typeof p?.key === 'string' && calendar(p.date)))) &&
    ['excluded', 'plannedKeys'].every(k => !(k in week) || stringList(week[k]));
}

const stringList = list => Array.isArray(list) && list.every(key => typeof key === 'string');

function validateProgress(data, errors) {
  if (data.weekly != null && !validWeek(data.weekly)) errors.push('Invalid weekly plan.');
  if (data.energyDate != null && !calendar(data.energyDate)) errors.push('Invalid energy date.');
  if (data.energyCheckins !== undefined && !(Array.isArray(data.energyCheckins) &&
      data.energyCheckins.every(r => calendar(r?.k) && ALLOWED_ENERGIES.has(r.e)))) errors.push('Invalid energy check-ins.');
  if (data.recommendationOrder != null && !stringList(data.recommendationOrder)) errors.push('Invalid task order.');
  if (data.breakReminder !== undefined && (!isPlainObject(data.breakReminder) ||
      data.breakReminder.after !== normalizeReminder(data.breakReminder).after)) errors.push('Invalid break reminder.');

  if (Array.isArray(data.tasks) && new Set(data.tasks.map(t => String(t?.id))).size !== data.tasks.length) {
    errors.push('Task IDs must be unique.');
  }
  if (Array.isArray(data.completionHistory) && data.completionHistory.some(r =>
    typeof r?.id !== 'string' || !r.id || typeof r.subject !== 'string' ||
    typeof r.at !== 'string' || !calendar(r.at.slice(0, 10)) || !Number.isFinite(Date.parse(r.at)))) {
    errors.push('Invalid completion history.');
  }
  if (Array.isArray(data.occurrenceHistory)) {
    const keys = new Set();
    for (const r of data.occurrenceHistory) {
      if (!Number.isSafeInteger(r?.taskId) || !calendar(r.scheduledFor) || !calendar(r.completedOn) ||
          r.completedOn < r.scheduledFor || typeof r.title !== 'string' || typeof r.subject !== 'string' ||
          r.key !== r.taskId + ':' + r.scheduledFor || keys.has(r.key)) {
        errors.push('Invalid or duplicate recurring completion.');
        break;
      }
      keys.add(r.key);
    }
  }
}

export function createStudyBackup(state, now = new Date()) {
  const data = {
    ...planningData(state ?? {}),
    name: typeof state?.name === 'string' ? state.name : '',
    subs: Array.isArray(state?.subs) ? [...state.subs] : [],
    time: ALLOWED_TIMES.has(state?.time) ? state.time : 'Morning',
    energy: ALLOWED_ENERGIES.has(state?.energy) ? state.energy : null,
    // Demo tasks use the same implicit 25 minutes as My tasks.
    tasks: Array.isArray(state?.tasks) ? structuredClone(state.tasks.map(t => ({ m: 25, ...t }))) : [],
    hist: Array.isArray(state?.hist) ? structuredClone(state.hist) : [],
    completionHistory: Array.isArray(state?.completionHistory) ? structuredClone(state.completionHistory) : [],
    occurrenceHistory: Array.isArray(state?.occurrenceHistory) ? structuredClone(state.occurrenceHistory) : [],
    focusHistory: Array.isArray(state?.focusHistory) ? structuredClone(state.focusHistory) : [],
    earnedBadges: Array.isArray(state?.earnedBadges) ? [...state.earnedBadges] : [],
    demoMode: state?.demoMode === true,
    streak: Number.isSafeInteger(state?.streak) && state.streak >= 0 ? state.streak : 0,
    set: isPlainObject(state?.set) ? { ...state.set } : {},
    pomodoro: isPlainObject(state?.pomodoro) ? { ...state.pomodoro } : undefined,
    workload: isPlainObject(state?.workload) ? structuredClone(state.workload) : undefined,
    subjectColors: isPlainObject(state?.subjectColors) ? { ...state.subjectColors } : {},
    activeTimer: null,
  };

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now instanceof Date ? now.toISOString() : String(now),
    data,
  };
}

/**
 * Validates a raw JSON backup string or parsed object strictly without mutating
 * any existing application state or localStorage entries.
 */
export function validateStudyBackup(rawInput, defaults = {}) {
  const errors = [];
  let parsed;

  if (typeof rawInput === 'string') {
    if (!rawInput.trim()) {
      return { ok: false, errors: ['Backup file is empty.'] };
    }
    if (rawInput.length > MAX_BACKUP_BYTES) {
      return { ok: false, errors: ['Backup file is too large (maximum 2 MB).'] };
    }
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      return { ok: false, errors: ['Backup file is not valid JSON.'] };
    }
  } else {
    parsed = rawInput;
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, errors: ['Backup must be a JSON object.'] };
  }

  if (hasForbiddenKey(parsed)) {
    return { ok: false, errors: ['Backup contains disallowed property names.'] };
  }

  if (parsed.format !== BACKUP_FORMAT) {
    errors.push(`Unsupported backup format. Expected "${BACKUP_FORMAT}".`);
  }

  if (!Number.isInteger(parsed.version) || !SUPPORTED_BACKUP_VERSIONS.includes(parsed.version)) {
    errors.push(
      `Unsupported backup version: ${String(parsed.version)}. Supported versions: ${SUPPORTED_BACKUP_VERSIONS.join(', ')}.`,
    );
  }

  const data = parsed.data;
  if (!isPlainObject(data)) {
    errors.push('Backup is missing a valid "data" object.');
    return { ok: false, errors };
  }

  for (const field of REQUIRED_DATA_FIELDS) {
    if (!(field in data)) {
      errors.push(`Missing required field: "${field}".`);
    }
  }

  if ('name' in data && (typeof data.name !== 'string' || data.name.length > 120)) {
    errors.push('name must be a string up to 120 characters.');
  }

  if ('subs' in data) {
    if (!Array.isArray(data.subs)) {
      errors.push('subs must be an array of strings.');
    } else {
      data.subs.forEach((sub, idx) => {
        if (typeof sub !== 'string' || !sub.trim()) {
          errors.push(`subs[${idx}] must be a non-empty string.`);
        }
      });
    }
  }

  if ('time' in data && !ALLOWED_TIMES.has(data.time)) {
    errors.push('time must be one of: Morning, Afternoon, Evening.');
  }

  if ('energy' in data && data.energy !== null && !ALLOWED_ENERGIES.has(data.energy)) {
    errors.push('energy must be null or one of: low, okay, great.');
  }

  if ('streak' in data && (!Number.isSafeInteger(data.streak) || data.streak < 0)) {
    errors.push('streak must be a non-negative integer.');
  }

  if ('demoMode' in data && typeof data.demoMode !== 'boolean') {
    errors.push('demoMode must be a boolean.');
  }

  if ('tasks' in data) {
    if (!Array.isArray(data.tasks)) {
      errors.push('tasks must be an array.');
    } else {
      data.tasks.forEach((task, idx) => validateTask(task, idx, errors));
    }
  }

  if ('hist' in data) {
    if (!Array.isArray(data.hist)) {
      errors.push('hist must be an array.');
    } else {
      data.hist.forEach((row, idx) => validateHistoryRow(row, idx, errors));
    }
  }

  validateProgress(data, errors);
  if ('completionHistory' in data && !Array.isArray(data.completionHistory)) {
    errors.push('completionHistory must be an array when provided.');
  }

  if ('occurrenceHistory' in data && !Array.isArray(data.occurrenceHistory)) {
    errors.push('occurrenceHistory must be an array when provided.');
  }

  if ('focusHistory' in data && !Array.isArray(data.focusHistory)) {
    errors.push('focusHistory must be an array when provided.');
  }

  if ('earnedBadges' in data) {
    if (!Array.isArray(data.earnedBadges) || data.earnedBadges.some(b => typeof b !== 'string')) {
      errors.push('earnedBadges must be an array of strings when provided.');
    }
  }

  if ('set' in data) {
    validateSettings(data.set, errors);
  }

  if ('pomodoro' in data && data.pomodoro !== undefined && !isPlainObject(data.pomodoro)) {
    errors.push('pomodoro must be an object when provided.');
  }

  if ('workload' in data && data.workload !== undefined && !isPlainObject(data.workload)) {
    errors.push('workload must be an object when provided.');
  }

  if ('subjectColors' in data && data.subjectColors !== undefined) {
    if (!isPlainObject(data.subjectColors)) {
      errors.push('subjectColors must be an object when provided.');
    } else {
      for (const [k, v] of Object.entries(data.subjectColors)) {
        if (!k.trim() || typeof v !== 'string' || !HEX_COLOR.test(v)) {
          errors.push(`subjectColors["${k}"] must be a valid #rrggbb hex color.`);
        }
      }
    }
  }

  const focusHistory = sanitizeFocusHistory(data.focusHistory);
  if (Array.isArray(data.focusHistory) && (focusHistory.length !== data.focusHistory.length ||
      focusHistory.some(r => !calendar(r.date)))) errors.push('Invalid focus history.');

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const base = structuredClone(isPlainObject(defaults) ? defaults : {});
  const nextState = {
    ...base,
    ...planningData(data),
    name: data.name,
    subs: [...data.subs],
    time: data.time,
    energy: data.energy ?? null,
    tasks: structuredClone(data.tasks),
    hist: structuredClone(data.hist),
    completionHistory: Array.isArray(data.completionHistory)
      ? structuredClone(data.completionHistory)
      : (base.completionHistory ?? []),
    occurrenceHistory: Array.isArray(data.occurrenceHistory)
      ? structuredClone(data.occurrenceHistory)
      : (base.occurrenceHistory ?? []),
    focusHistory,
    earnedBadges: normalizeEarnedBadges(data.earnedBadges),
    demoMode: data.demoMode === true,
    streak: Number.isSafeInteger(data.streak) && data.streak >= 0 ? data.streak : 0,
    set: { ...(isPlainObject(base.set) ? base.set : {}), ...data.set },
    pomodoro: normalizePomodoroSettings(data.pomodoro, base.pomodoro),
    workload: normalizeWorkloadState(data.workload),
    subjectColors: isPlainObject(data.subjectColors)
      ? Object.fromEntries(
          Object.entries(data.subjectColors).map(([k, v]) => [k.trim().toLowerCase(), v.toLowerCase()]),
        )
      : {},
    activeTimer: null,
  };

  return { ok: true, version: parsed.version, data: nextState };
}

/**
 * Validates and imports a JSON backup into `storage`. Existing data in `storage`
 * is never modified when validation fails.
 */
export function importStudyBackup(storage, rawInput, defaults = {}, key = STORAGE_KEY, confirmReplace) {
  const result = validateStudyBackup(rawInput, defaults);
  if (!result.ok) {
    return result;
  }
  if (confirmReplace && !confirmReplace(result.data)) return { ok: false, cancelled: true };
  const failed = { ok: false, errors: ['Could not save imported backup because browser storage is unavailable or full.'] };
  let previous;
  try {
    previous = storage.getItem(key);
  } catch {
    return failed;
  }
  if (!saveState(storage, result.data, key)) return failed;
  try {
    if (storage.getItem(key) === JSON.stringify(result.data)) return result;
  } catch {
    // Restore the previous snapshot if the new write cannot be verified.
  }
  try {
    if (previous === null) storage.removeItem(key);
    else storage.setItem(key, previous);
  } catch {
    return { ok: false, errors: ['Could not verify or recover browser storage.'], uncertain: true };
  }
  return failed;
}

function csvCell(value) {
  let content = String(value ?? '');
  if (/^\s*[=+\-@]|^[\t\r\n]/.test(content)) content = "'" + content;
  return '"' + content.replaceAll('"', '""') + '"';
}

export function historyCsv(state) {
  const rows = [['Task ID', 'Title', 'Subject', 'Recurring', 'Scheduled date', 'Completed date', 'Completed timestamp']];
  const titles = new Map(state.tasks.map(t => [String(t.id), t.t]));
  const activity = new Map(state.completionHistory.map(r => [String(r.id), r]));
  // Prefer the historical title and local dates over today's mutable task.
  const occurrences = new Map(state.occurrenceHistory.map(r => [r.key, r]));
  for (const r of occurrences.values()) {
    rows.push([r.taskId, r.title, r.subject, 'Yes', r.scheduledFor, r.completedOn, activity.get(r.key)?.at]);
    activity.delete(r.key);
  }
  for (const r of activity.values()) {
    const parts = /^(-?\d+):(\d{4}-\d{2}-\d{2})$/.exec(r.id);
    const id = parts ? parts[1] : String(r.id);
    const scheduled = parts?.[2];
    rows.push([id, titles.get(id), r.subject, scheduled ? 'Yes' : 'No', scheduled, '', r.at]);
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
