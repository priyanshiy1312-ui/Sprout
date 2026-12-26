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

function clampInt(value, min, max, fallback) {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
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
  const opts = normalizePomodoroSettings({ ...options, focusMinutes });
  const seconds = opts.focusMinutes * 60;
  const shortBreak = opts.shortBreakMinutes * 60;
  const longBreak = opts.longBreakMinutes * 60;
  const completedFocus = Number.isInteger(options?.completedFocus) && options.completedFocus > 0
    ? options.completedFocus
    : 0;
  return {
    on: true,
    left: seconds,
    total: seconds,
    run: true,
    mode: 'focus',
    breakType: null,
    m: seconds,
    shortBreak,
    longBreak,
    longBreakInterval: opts.longBreakInterval,
    completedFocus,
    recorded: false,
  };
}

export function pauseOrResume(timer) {
  return { ...timer, run: !timer.run };
}

export function resetTimer(timer) {
  return { ...timer, left: timer.total, run: false, recorded: false };
}

export function recommendedBreakType(timer) {
  const completed = Number.isInteger(timer?.completedFocus) ? timer.completedFocus : 0;
  const interval = Number.isInteger(timer?.longBreakInterval) && timer.longBreakInterval >= MIN_LONG_BREAK_INTERVAL
    ? timer.longBreakInterval
    : DEFAULT_POMODORO.longBreakInterval;
  return completed > 0 && completed % interval === 0 ? 'long' : 'short';
}

export function switchTimerMode(timer, targetMode) {
  const shortSec = Number.isFinite(timer.shortBreak) && timer.shortBreak > 0
    ? timer.shortBreak
    : DEFAULT_POMODORO.shortBreakMinutes * 60;
  const longSec = Number.isFinite(timer.longBreak) && timer.longBreak > 0
    ? timer.longBreak
    : DEFAULT_POMODORO.longBreakMinutes * 60;

  if (targetMode === 'focus') {
    return { ...timer, mode: 'focus', breakType: null, left: timer.m, total: timer.m, run: true, recorded: false };
  }
  if (targetMode === 'longBreak') {
    return { ...timer, mode: 'break', breakType: 'long', left: longSec, total: longSec, run: true, recorded: false };
  }
  if (targetMode === 'shortBreak' || targetMode === 'break') {
    return { ...timer, mode: 'break', breakType: 'short', left: shortSec, total: shortSec, run: true, recorded: false };
  }

  if (timer.mode === 'focus') {
    const kind = recommendedBreakType(timer);
    const sec = kind === 'long' ? longSec : shortSec;
    return { ...timer, mode: 'break', breakType: kind, left: sec, total: sec, run: true, recorded: false };
  }
  return { ...timer, mode: 'focus', breakType: null, left: timer.m, total: timer.m, run: true, recorded: false };
}

export function applyTimerDurations(timer, settings) {
  const opts = normalizePomodoroSettings(settings);
  const m = opts.focusMinutes * 60;
  const shortBreak = opts.shortBreakMinutes * 60;
  const longBreak = opts.longBreakMinutes * 60;
  const next = { ...timer, m, shortBreak, longBreak, longBreakInterval: opts.longBreakInterval };

  if (timer.mode === 'focus' && timer.total !== m) {
    return { ...next, left: m, total: m, recorded: false };
  }
  if (timer.mode === 'break' && timer.breakType === 'long' && timer.total !== longBreak) {
    return { ...next, left: longBreak, total: longBreak, recorded: false };
  }
  if (timer.mode === 'break' && timer.breakType !== 'long' && timer.total !== shortBreak) {
    return { ...next, left: shortBreak, total: shortBreak, recorded: false };
  }
  return next;
}

export function advanceTimer(timer) {
  if (!timer.run) return timer;
  const left = Math.max(0, timer.left - 1);
  return { ...timer, left, run: left > 0 };
}

export function recordFocusSession(history, timer, { now = new Date(), dateKey, energy = null } = {}) {
  const list = Array.isArray(history) ? history : [];
  if (!timer || timer.mode !== 'focus' || timer.left !== 0 || timer.recorded) {
    return { history: list, timer, entry: null };
  }
  const durationMinutes = Math.max(1, Math.round((timer.total || timer.m || 60) / 60));
  const completedAt = now.toISOString();
  const date = typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : completedAt.slice(0, 10);
  const entry = {
    id: `${now.getTime()}-${list.length + 1}`,
    completedAt,
    date,
    durationMinutes,
    mode: 'focus',
    ...(typeof energy === 'string' && energy ? { energy } : {}),
  };
  const updated = [...list, entry].slice(-MAX_FOCUS_HISTORY);
  const completedFocus = (Number.isInteger(timer.completedFocus) ? timer.completedFocus : 0) + 1;
  return {
    history: updated,
    timer: { ...timer, recorded: true, completedFocus },
    entry,
  };
}

export function sanitizeFocusHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    if (typeof item.id !== 'string' || !item.id) return false;
    if (typeof item.completedAt !== 'string' || !Number.isFinite(Date.parse(item.completedAt))) return false;
    if (typeof item.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return false;
    if (!Number.isFinite(item.durationMinutes) || item.durationMinutes < 1 || item.durationMinutes > MAX_FOCUS_MINUTES) return false;
    return item.mode === 'focus';
  });
  return valid.slice(-MAX_FOCUS_HISTORY).map(item => ({
    id: item.id,
    completedAt: item.completedAt,
    date: item.date,
    durationMinutes: Math.round(item.durationMinutes),
    mode: 'focus',
    ...(typeof item.energy === 'string' && item.energy ? { energy: item.energy } : {}),
  }));
}

export function summarizeFocusHistory(history, todayKey) {
  const list = Array.isArray(history) ? history : [];
  let totalMinutes = 0;
  let todaySessions = 0;
  let todayMinutes = 0;
  for (const item of list) {
    const mins = Number.isFinite(item?.durationMinutes) ? item.durationMinutes : 0;
    totalMinutes += mins;
    if (todayKey && item?.date === todayKey) {
      todaySessions += 1;
      todayMinutes += mins;
    }
  }
  return {
    totalSessions: list.length,
    totalMinutes,
    todaySessions,
    todayMinutes,
  };
}

export function formatTime(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
