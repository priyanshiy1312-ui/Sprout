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
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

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
  if (task.note !== undefined && typeof task.note !== 'string') {
    errors.push(`${prefix}.note must be a string when provided.`);
  }
  if (task.priority !== undefined && task.priority !== null && !ALLOWED_PRIORITIES.has(task.priority)) {
    errors.push(`${prefix}.priority must be one of: low, medium, high.`);
  }
  if (task.deadline !== undefined && task.deadline !== null &&
      (typeof task.deadline !== 'string' || !DATE_KEY.test(task.deadline))) {
    errors.push(`${prefix}.deadline must be a YYYY-MM-DD date string or null.`);
  }
  if (task.scheduledFor !== undefined && task.scheduledFor !== null &&
      (typeof task.scheduledFor !== 'string' || !DATE_KEY.test(task.scheduledFor))) {
    errors.push(`${prefix}.scheduledFor must be a YYYY-MM-DD date string or null.`);
  }
  if (task.completedOn !== undefined && task.completedOn !== null &&
      (typeof task.completedOn !== 'string' || !DATE_KEY.test(task.completedOn))) {
    errors.push(`${prefix}.completedOn must be a YYYY-MM-DD date string or null.`);
  }
}

function validateHistoryRow(row, index, errors) {
  const prefix = `hist[${index}]`;
  if (!isPlainObject(row)) {
    errors.push(`${prefix} must be an object.`);
    return;
  }
  if (typeof row.e !== 'string' || !row.e.trim()) {
    errors.push(`${prefix}.e must be a non-empty string.`);
  }
  if (typeof row.d !== 'string' || !row.d.trim()) {
    errors.push(`${prefix}.d must be a non-empty string.`);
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

export function createStudyBackup(state, now = new Date()) {
  const data = {
    name: typeof state?.name === 'string' ? state.name : '',
    subs: Array.isArray(state?.subs) ? [...state.subs] : [],
    time: ALLOWED_TIMES.has(state?.time) ? state.time : 'Morning',
    energy: ALLOWED_ENERGIES.has(state?.energy) ? state.energy : null,
    tasks: Array.isArray(state?.tasks) ? structuredClone(state.tasks) : [],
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

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const base = structuredClone(isPlainObject(defaults) ? defaults : {});
  const nextState = {
    ...base,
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
    focusHistory: sanitizeFocusHistory(data.focusHistory),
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
export function importStudyBackup(storage, rawInput, defaults = {}, key = STORAGE_KEY) {
  const result = validateStudyBackup(rawInput, defaults);
  if (!result.ok) {
    return result;
  }
  const saved = saveState(storage, result.data, key);
  if (!saved) {
    return {
      ok: false,
      errors: ['Could not save imported backup because browser storage is unavailable or full.'],
    };
  }
  return result;
}
