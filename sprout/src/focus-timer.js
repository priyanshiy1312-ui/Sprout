// Deterministic timer transitions; browser interval management stays in main.js.
export const DEFAULT_POMODORO = Object.freeze({
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  customized: false,
  sound: false,
});

export const MIN_DURATION = 1;
export const MAX_FOCUS_MINUTES = 120;
export const MAX_BREAK_MINUTES = 60;
export const MIN_LONG_BREAK_INTERVAL = 2;
export const MAX_LONG_BREAK_INTERVAL = 10;
export const MAX_FOCUS_HISTORY = 100;
export const VALID_SESSION_STATUSES = Object.freeze(['completed', 'interrupted', 'cancelled']);

let sessionSeq = 0;
function makeSessionId(nowMs = Date.now()) {
  sessionSeq += 1;
  return `fs-${nowMs}-${sessionSeq}`;
}

function clampInt(value, min, max, fallback) {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function validateDurationInput(raw, min, max, label) {
  const text = String(raw ?? '').trim();
  if (!text || !/^\d+$/.test(text)) {
    return { value: null, error: `${label} must be a whole number between ${min} and ${max}.` };
  }
  const num = Number(text);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { value: null, error: `${label} must be a whole number between ${min} and ${max}.` };
  }
  return { value: num, error: null };
}

export function normalizePomodoroSettings(settings, fallback = DEFAULT_POMODORO) {
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULT_POMODORO;
  const src = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
  return {
    focusMinutes: clampInt(src.focusMinutes, MIN_DURATION, MAX_FOCUS_MINUTES, base.focusMinutes ?? DEFAULT_POMODORO.focusMinutes),
    shortBreakMinutes: clampInt(src.shortBreakMinutes, MIN_DURATION, MAX_BREAK_MINUTES, base.shortBreakMinutes ?? DEFAULT_POMODORO.shortBreakMinutes),
    longBreakMinutes: clampInt(src.longBreakMinutes, MIN_DURATION, MAX_BREAK_MINUTES, base.longBreakMinutes ?? DEFAULT_POMODORO.longBreakMinutes),
    longBreakInterval: clampInt(src.longBreakInterval, MIN_LONG_BREAK_INTERVAL, MAX_LONG_BREAK_INTERVAL, base.longBreakInterval ?? DEFAULT_POMODORO.longBreakInterval),
    customized: typeof src.customized === 'boolean' ? src.customized : Boolean(base.customized),
    sound: typeof src.sound === 'boolean' ? src.sound : Boolean(base.sound),
  };
}

export function newFocusTimer(focusMinutes, options = {}) {
  const taskId = Number.isSafeInteger(options?.taskId) ? options.taskId : undefined;
  const opts = normalizePomodoroSettings({ ...options, focusMinutes });
  const seconds = opts.focusMinutes * 60;
  const shortBreak = opts.shortBreakMinutes * 60;
  const longBreak = opts.longBreakMinutes * 60;
  const completedFocus = Number.isInteger(options?.completedFocus) && options.completedFocus > 0
    ? options.completedFocus
    : 0;
  const nowMs = Number.isFinite(options?.nowMs) ? options.nowMs : null;
  const sessionId = typeof options?.sessionId === 'string' && options.sessionId
    ? options.sessionId
    : makeSessionId(nowMs ?? Date.now());
  return {
    on: true,
    left: seconds,
    total: seconds,
    run: true,
    mode: 'focus',
    breakType: null,
    m: seconds,
    ...(taskId !== undefined ? { taskId } : {}),
    shortBreak,
    longBreak,
    longBreakInterval: opts.longBreakInterval,
    completedFocus,
    recorded: false,
    sessionId,
    endsAt: nowMs !== null ? nowMs + seconds * 1000 : null,
  };

}

export function pauseOrResume(timer, nowMs = null) {
  const hasClock = Number.isFinite(nowMs);
  if (timer.run) {
    const synced = hasClock ? syncTimer(timer, nowMs) : timer;
    return { ...synced, run: false, endsAt: null };
  }
  return {
    ...timer,
    run: true,
    endsAt: hasClock ? nowMs + timer.left * 1000 : null,
  };
}

export function resetTimer(timer, nowMs = Date.now()) {
  return {
    ...timer,
    left: timer.total,
    run: false,
    recorded: false,
    endsAt: null,
    sessionId: makeSessionId(nowMs),
  };
}

export function recommendedBreakType(timer) {
  const completed = Number.isInteger(timer?.completedFocus) ? timer.completedFocus : 0;
  const interval = Number.isInteger(timer?.longBreakInterval) && timer.longBreakInterval >= MIN_LONG_BREAK_INTERVAL
    ? timer.longBreakInterval
    : DEFAULT_POMODORO.longBreakInterval;
  return completed > 0 && completed % interval === 0 ? 'long' : 'short';
}

export function switchTimerMode(timer, targetMode, nowMs = null) {
  const shortSec = Number.isFinite(timer.shortBreak) && timer.shortBreak > 0
    ? timer.shortBreak
    : DEFAULT_POMODORO.shortBreakMinutes * 60;
  const longSec = Number.isFinite(timer.longBreak) && timer.longBreak > 0
    ? timer.longBreak
    : DEFAULT_POMODORO.longBreakMinutes * 60;
  const hasClock = Number.isFinite(nowMs);
  const endsAt = sec => (hasClock ? nowMs + sec * 1000 : null);
  const nextSessionId = makeSessionId(hasClock ? nowMs : Date.now());

  if (targetMode === 'focus') {
    return {
      ...timer, mode: 'focus', breakType: null, left: timer.m, total: timer.m,
      run: true, recorded: false, sessionId: nextSessionId, endsAt: endsAt(timer.m),
    };
  }
  if (targetMode === 'longBreak') {
    return {
      ...timer, mode: 'break', breakType: 'long', left: longSec, total: longSec,
      run: true, recorded: false, sessionId: nextSessionId, endsAt: endsAt(longSec),
    };
  }
  if (targetMode === 'shortBreak' || targetMode === 'break') {
    return {
      ...timer, mode: 'break', breakType: 'short', left: shortSec, total: shortSec,
      run: true, recorded: false, sessionId: nextSessionId, endsAt: endsAt(shortSec),
    };
  }

  if (timer.mode === 'focus') {
    const kind = recommendedBreakType(timer);
    const sec = kind === 'long' ? longSec : shortSec;
    return {
      ...timer, mode: 'break', breakType: kind, left: sec, total: sec,
      run: true, recorded: false, sessionId: nextSessionId, endsAt: endsAt(sec),
    };
  }
  return {
    ...timer, mode: 'focus', breakType: null, left: timer.m, total: timer.m,
    run: true, recorded: false, sessionId: nextSessionId, endsAt: endsAt(timer.m),
  };
}

export function applyTimerDurations(timer, settings, nowMs = null) {
  const opts = normalizePomodoroSettings(settings);
  const m = opts.focusMinutes * 60;
  const shortBreak = opts.shortBreakMinutes * 60;
  const longBreak = opts.longBreakMinutes * 60;
  const hasClock = Number.isFinite(nowMs);
  const next = { ...timer, m, shortBreak, longBreak, longBreakInterval: opts.longBreakInterval };

  const updatePhase = sec => ({
    ...next,
    left: sec,
    total: sec,
    recorded: false,
    sessionId: makeSessionId(hasClock ? nowMs : Date.now()),
    endsAt: next.run && hasClock ? nowMs + sec * 1000 : null,
  });

  if (timer.mode === 'focus' && timer.total !== m) return updatePhase(m);
  if (timer.mode === 'break' && timer.breakType === 'long' && timer.total !== longBreak) return updatePhase(longBreak);
  if (timer.mode === 'break' && timer.breakType !== 'long' && timer.total !== shortBreak) return updatePhase(shortBreak);
  return next;
}

export function advanceTimer(timer) {
  if (!timer.run) return timer;
  const left = Math.max(0, timer.left - 1);
  return { ...timer, left, run: left > 0 };
}

export function syncTimer(timer, nowMs = Date.now()) {
  if (!timer || !timer.on || !timer.run) return timer;
  if (!Number.isFinite(timer.endsAt)) {
    return { ...timer, endsAt: nowMs + timer.left * 1000 };
  }
  const left = Math.max(0, Math.ceil((timer.endsAt - nowMs) / 1000));
  return {
    ...timer,
    left,
    run: left > 0,
    endsAt: left > 0 ? timer.endsAt : null,
  };
}

export function elapsedSessionSeconds(timer) {
  if (!timer || !Number.isFinite(timer.total) || !Number.isFinite(timer.left)) return 0;
  return Math.max(0, timer.total - timer.left);
}

export function recordFocusSession(history, timer, { now = new Date(), dateKey, energy = null, status = 'completed' } = {}) {
  const list = Array.isArray(history) ? history : [];
  if (!timer || timer.mode !== 'focus' || timer.recorded) {
    return { history: list, timer, entry: null };
  }
  const safeStatus = VALID_SESSION_STATUSES.includes(status) ? status : 'completed';
  const elapsedSeconds = elapsedSessionSeconds(timer);
  const plannedMinutes = Math.max(1, Math.round((timer.total || timer.m || 60) / 60));

  if (safeStatus === 'completed' && timer.left !== 0) {
    return { history: list, timer, entry: null };
  }
  if (safeStatus !== 'completed' && elapsedSeconds < 1) {
    return { history: list, timer, entry: null };
  }

  const sessionId = typeof timer.sessionId === 'string' && timer.sessionId
    ? timer.sessionId
    : null;
  if (sessionId && list.some(item => item?.sessionId === sessionId)) {
    return { history: list, timer: { ...timer, recorded: true }, entry: null };
  }

  const durationMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
  const completedAt = now.toISOString();
  const date = typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : completedAt.slice(0, 10);
    const taskId = Number.isSafeInteger(timer.taskId) ? timer.taskId : null;
  const entry = {
    id: `${now.getTime()}-${list.length + 1}`,
    ...(sessionId ? { sessionId } : {}),
    completedAt,
    date,
    durationMinutes,
    plannedMinutes,
    elapsedSeconds,
    status: safeStatus,
    mode: 'focus',
    ...(taskId !== null ? { taskId } : {}),
    ...(typeof energy === 'string' && energy ? { energy } : {}),
  };
  const updated = [...list, entry].slice(-MAX_FOCUS_HISTORY);
  const completedFocus = safeStatus === 'completed'
    ? (Number.isInteger(timer.completedFocus) ? timer.completedFocus : 0) + 1
    : (Number.isInteger(timer.completedFocus) ? timer.completedFocus : 0);
  return {
    history: updated,
    timer: { ...timer, recorded: true, completedFocus },
    entry,
  };
}
export function sanitizeActiveTimer(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.on !== true) return null;
  if (raw.mode !== 'focus' && raw.mode !== 'break') return null;
  const {taskId}=raw;
  const validTaskId = Number.isSafeInteger(taskId)? taskId:undefined;
  const maxTotal = MAX_FOCUS_MINUTES * 60;
  if (!Number.isFinite(raw.total) || raw.total < 60 || raw.total > maxTotal) return null;
  if (!Number.isFinite(raw.left) || raw.left < 0 || raw.left > raw.total) return null;
  const m = Number.isFinite(raw.m) && raw.m >= 60 && raw.m <= maxTotal ? Math.round(raw.m) : DEFAULT_POMODORO.focusMinutes * 60;
  const shortBreak = Number.isFinite(raw.shortBreak) && raw.shortBreak >= 60 && raw.shortBreak <= MAX_BREAK_MINUTES * 60
    ? Math.round(raw.shortBreak) : DEFAULT_POMODORO.shortBreakMinutes * 60;
  const longBreak = Number.isFinite(raw.longBreak) && raw.longBreak >= 60 && raw.longBreak <= MAX_BREAK_MINUTES * 60
    ? Math.round(raw.longBreak) : DEFAULT_POMODORO.longBreakMinutes * 60;
  const longBreakInterval = clampInt(raw.longBreakInterval, MIN_LONG_BREAK_INTERVAL, MAX_LONG_BREAK_INTERVAL, DEFAULT_POMODORO.longBreakInterval);
  const completedFocus = Number.isInteger(raw.completedFocus) && raw.completedFocus >= 0 ? raw.completedFocus : 0;
  const breakType = raw.mode === 'break'
    ? (raw.breakType === 'long' ? 'long' : 'short')
    : null;
  const run = typeof raw.run === 'boolean' ? raw.run : false;
  const endsAt = run && Number.isFinite(raw.endsAt) && raw.endsAt > 0 ? raw.endsAt : null;
  const sessionId = typeof raw.sessionId === 'string' && raw.sessionId ? raw.sessionId : makeSessionId();
  return {
    on: true,
    mode: raw.mode,
    breakType,
    total: Math.round(raw.total),
    left: Math.round(raw.left),
    run,
    m,
    shortBreak,
    ...(taskId !== undefined ? { taskId } : {}),
    longBreak,
    longBreakInterval,
    completedFocus,
    recorded: Boolean(raw.recorded),
    sessionId,
    endsAt,
  };
}

export function sanitizeFocusHistory(raw) {
  if (!Array.isArray(raw)) return [];

  const seenSessions = new Set();
  const valid = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const taskId=Number.isSafeInteger(item.taskId)?item.taskId:null

    if (typeof item.id !== 'string' || !item.id) continue;
    if (typeof item.completedAt !== 'string' || !Number.isFinite(Date.parse(item.completedAt))) continue;
    if (typeof item.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) continue;
    if (!Number.isFinite(item.durationMinutes) || item.durationMinutes < 1 || item.durationMinutes > MAX_FOCUS_MINUTES) continue;
    if (item.mode !== 'focus') continue;
    const status = item.status === undefined
      ? 'completed'
      : (VALID_SESSION_STATUSES.includes(item.status) ? item.status : null);
    if (!status) continue;
    const sessionId = typeof item.sessionId === 'string' && item.sessionId ? item.sessionId : null;
    if (sessionId) {
      if (seenSessions.has(sessionId)) continue;
      seenSessions.add(sessionId);
    }
    const plannedMinutes = Number.isFinite(item.plannedMinutes) && item.plannedMinutes >= 1 && item.plannedMinutes <= MAX_FOCUS_MINUTES
      ? Math.round(item.plannedMinutes)
      : Math.round(item.durationMinutes);
    const elapsedSeconds = Number.isFinite(item.elapsedSeconds) && item.elapsedSeconds >= 0 && item.elapsedSeconds <= MAX_FOCUS_MINUTES * 60
      ? Math.round(item.elapsedSeconds)
      : Math.round(item.durationMinutes) * 60;
    valid.push({
      id: item.id,
      ...(sessionId ? { sessionId } : {}),
      completedAt: item.completedAt,
      date: item.date,
      durationMinutes: Math.round(item.durationMinutes),
      plannedMinutes,
      elapsedSeconds,
      status,
      mode: 'focus',
      ...(taskId !== null ? { taskId } : {}),
      ...(typeof item.energy === 'string' && item.energy ? { energy: item.energy } : {}),
    });
  }
  return valid.slice(-MAX_FOCUS_HISTORY);
}

export function filterFocusHistory(history, { date = '', duration = 'all', status = 'all' } = {}) {
  const list = Array.isArray(history) ? history : [];
  return list.filter(item => {
    if (date && item.date !== date) return false;
    const itemStatus = item.status || 'completed';
    if (status && status !== 'all' && itemStatus !== status) return false;
    const mins = Number.isFinite(item.durationMinutes) ? item.durationMinutes : 0;
    if (duration === 'short' && mins > 15) return false;
    if (duration === 'medium' && (mins <= 15 || mins > 30)) return false;
    if (duration === 'long' && mins <= 30) return false;
    return true;
  });
}


export function summarizeFocusHistory(history, todayKey) {
  const list = Array.isArray(history) ? history : [];
  let totalSessions = 0;
  let totalMinutes = 0;
  let todaySessions = 0;
  let todayMinutes = 0;
  let interruptedSessions = 0;
  for (const item of list) {
    const status = item?.status || 'completed';
    if (status !== 'completed') {
      interruptedSessions += 1;
      continue;
    }
    const mins = Number.isFinite(item?.durationMinutes) ? item.durationMinutes : 0;
    totalSessions += 1;
    totalMinutes += mins;
    if (todayKey && item?.date === todayKey) {
      todaySessions += 1;
      todayMinutes += mins;
    }
  }
  return {
    totalSessions,
    totalMinutes,
    todaySessions,
    todayMinutes,
    interruptedSessions,
    allEntries: list.length,
  };
}
export function getTaskActualMinutes(history, taskId) {
  if (!Number.isSafeInteger(taskId)) return 0;

  return (Array.isArray(history) ? history : [])
    .filter(item =>
      item?.taskId === taskId &&
      (item?.status || 'completed') === 'completed'
    )
    .reduce((total, item) =>
      total + (Number.isFinite(item.durationMinutes) ? item.durationMinutes : 0), 0);
}

export function formatTime(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
