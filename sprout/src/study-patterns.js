
import { calendar, localDateKey } from './recurrence.js';
import { MAX_FOCUS_MINUTES } from './focus-timer.js';

export const HISTORY_DAYS = 28;
export const MIN_COMPLETIONS = 10;
export const MIN_STUDY_DAYS = 5;

export const PERIODS = [
  'Early morning',
  'Morning',
  'Afternoon',
  'Evening',
];

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const ENERGY_LEVELS = ['low', 'okay', 'great'];

function historyStart(now) {
  const start = new Date(now);
  start.setDate(start.getDate() - HISTORY_DAYS + 1);
  return localDateKey(start);
}

function inWindow(key, now) {
  return Boolean(calendar(key)) &&
    key >= historyStart(now) &&
    key <= localDateKey(now);
}

export function getStudyPeriod(hour) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    return null;
  }

  if (hour < 6) return 'Early morning';
  if (hour < 12) return 'Morning';
  if (hour < 18) return 'Afternoon';

  return 'Evening';
}

export function normalizeHistory(history = [], now = new Date()) {
  const records = new Map();

  for (const entry of Array.isArray(history) ? history : []) {
    if (
      typeof entry?.id !== 'string' ||
      !entry.id.trim() ||
      typeof entry.at !== 'string'
    ) continue;

    const date = new Date(entry.at);

    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString() !== entry.at ||
      date > now
    ) continue;

    const dateKey = localDateKey(date);

    if (!inWindow(dateKey, now)) continue;

    const id = entry.id.trim();
    const previous = records.get(id);

    if (previous && previous.at >= entry.at) continue;

    records.set(id, {
      id,
      at: entry.at,
      date: dateKey,
      weekday: WEEKDAYS[date.getDay()],
      period: getStudyPeriod(entry.hour),
    });
  }

  return [...records.values()];
}

function groupCompletions(entries, labels, field) {
  return labels.map(label => {
    const matches = entries.filter(entry => entry[field] === label);

    return {
      label,
      count: matches.length,
      days: new Set(matches.map(entry => entry.date)).size,
    };
  });
}

function strongestPattern(groups, minDays = 3) {
  const ranked = [...groups].sort((a, b) => b.count - a.count);
  const [first, second] = ranked;

  if (
    !first ||
    first.count < 3 ||
    first.days < minDays ||
    (second && first.count === second.count)
  ) return null;

  return first;
}

function analyzeEnergy(checkins, entries, now) {
  const energyByDate = new Map();

  for (const row of Array.isArray(checkins) ? checkins : []) {
    if (
      !row ||
      !inWindow(row.k, now) ||
      !ENERGY_LEVELS.includes(row.e)
    ) continue;

    // Today's activity may still be incomplete.
    if (row.k === localDateKey(now)) continue;

    energyByDate.set(row.k, row.e);
  }

  const counts = new Map();

  for (const entry of entries) {
    counts.set(entry.date, (counts.get(entry.date) || 0) + 1);
  }

  return ENERGY_LEVELS.map(level => {
    const dates = [...energyByDate]
      .filter(([, energy]) => energy === level)
      .map(([date]) => date);

    const completed = dates.reduce(
      (sum, date) => sum + (counts.get(date) || 0),
      0
    );

    return {
      level,
      days: dates.length,
      completed,
      average: dates.length >= 3
        ? completed / dates.length
        : null,
    };
  });
}

function analyzeFocus(history, now) {
  const sessions = new Map();

  for (const row of Array.isArray(history) ? history : []) {
    if (
        row?.mode !== 'focus' ||
        row.demoMode === true ||
        (row.status ?? 'completed') !== 'completed' ||
        typeof row.id !== 'string' ||
        !row.id.trim() ||
        typeof row.completedAt !== 'string' ||
        !inWindow(row.date, now) ||
        !Number.isFinite(row.durationMinutes) ||
        row.durationMinutes < 1 ||
        row.durationMinutes > MAX_FOCUS_MINUTES
    ) continue;

    const date = new Date(row.completedAt);

    if (
        !Number.isFinite(date.getTime()) ||
        date.toISOString() !== row.completedAt ||
        date > now
    ) continue;

        const key = row.sessionId || row.id;
        sessions.set(key, row);
    }

  const records = [...sessions.values()];
  const minutes = records.reduce(
    (sum, row) => sum + row.durationMinutes,
    0
  );

  const days = new Set(records.map(row => row.date)).size;

  return {
    sessions: records.length,
    days,
    minutes,
    averageMinutes: records.length >= 3 && days >= 2
      ? Math.round(minutes / records.length)
      : null,
  };
}

export function analyzeStudyPatterns({
  completionHistory = [],
  energyCheckins = [],
  focusHistory = [],
  demoMode = false,
  now = new Date(),
} = {}) {
  const entries = normalizeHistory(
    demoMode ? [] : completionHistory,
    now
  );

  const activeDays = new Set(entries.map(entry => entry.date)).size;
  const timedEntries = entries.filter(entry => entry.period !== null);
  const timedDays = new Set(timedEntries.map(entry => entry.date)).size;

  const periods = groupCompletions(entries, PERIODS, 'period');
  const weekdays = groupCompletions(entries, WEEKDAYS, 'weekday');

  const sufficientHistory =
    entries.length >= MIN_COMPLETIONS &&
    activeDays >= MIN_STUDY_DAYS;

  const sufficientTimedHistory =
    timedEntries.length >= MIN_COMPLETIONS &&
    timedDays >= MIN_STUDY_DAYS;

  const bestPeriod = sufficientTimedHistory
    ? strongestPattern(periods)
    : null;

  const bestWeekday = sufficientHistory
    ? strongestPattern(weekdays, 2)
    : null;

  const energy = analyzeEnergy(
    demoMode ? [] : energyCheckins,
    entries,
    now
  );

  const focus = analyzeFocus(
    demoMode ? [] : focusHistory,
    now
  );

  const predictions = [];

  if (bestPeriod) {
    predictions.push({
      type: 'time',
      title: 'Suggested study time',
      message: `Try a study block in the ${bestPeriod.label.toLowerCase()}.`,
      evidence: `${bestPeriod.count} recorded completions across ${bestPeriod.days} days.`,
    });
  }

  if (bestWeekday) {
    predictions.push({
      type: 'weekday',
      title: 'Suggested study day',
      message: `${bestWeekday.label} may be a useful day for an important study task.`,
      evidence: `${bestWeekday.count} recorded completions across ${bestWeekday.days} dates.`,
    });
  }

  if (focus.averageMinutes !== null) {
    predictions.push({
      type: 'focus',
      title: 'Suggested focus duration',
      message: `Try a ${focus.averageMinutes}-minute focus session if it feels comfortable.`,
      evidence: `Average of ${focus.sessions} completed focus sessions.`,
    });
  }

  return {
    demoMode,
    sufficientHistory,
    sufficientTimedHistory,
    historyDays: HISTORY_DAYS,
    totalCompletions: entries.length,
    activeDays,
    timedCompletions: timedEntries.length,
    periods,
    weekdays,
    energy,
    focus,
    bestPeriod,
    bestWeekday,
    predictions,
  };
}
