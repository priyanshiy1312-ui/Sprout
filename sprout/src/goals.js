// Study goals: pure calculations. Progress is always derived, never stored.
import { calendar, localDateKey } from './recurrence.js';

const shift = (key, days) => {
  const date = calendar(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
export const weekStart = key => shift(key, -((calendar(key).getUTCDay() + 6) % 7));
const valid = (value, max) => Number.isFinite(value) && value > 0 && value <= max ? value : null;

export function cleanGoals(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter(goal => goal && calendar(goal.from))
    .map(goal => ({ from: goal.from, hours: valid(goal.hours, 24), tasks: valid(goal.tasks, 500) }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

// One entry per day on which goals changed, so past periods keep their old targets.
export function setGoals(history, today, { hours, tasks }) {
  const earlier = cleanGoals(history).filter(goal => goal.from !== today);
  return cleanGoals([...earlier, { from: today, hours, tasks }]);
}

export const goalOn = (history, key) =>
  cleanGoals(history).filter(goal => goal.from <= key).at(-1) || null;

// Actual time on the focus timer, including sessions stopped early.
export const hoursOn = (sessions, key) => (sessions || [])
  .filter(session => session.date === key)
  .reduce((sum, session) => sum + session.elapsedSeconds, 0) / 3600;

// Unchecked tasks are removed from completionHistory, so they never count.
export function tasksInWeek(completions, start) {
  const end = shift(start, 6);
  return (completions || []).filter(entry => {
    const key = localDateKey(new Date(entry.at));
    return key && key >= start && key <= end;
  }).length;
}

export function dailyProgress(state, today, days = 7) {
  return Array.from({ length: days }, (_, i) => shift(today, -i)).flatMap(key => {
    const target = goalOn(state.goalHistory, key)?.hours;
    return target ? [{ key, done: hoursOn(state.focusHistory, key), target }] : [];
  });
}

export function weeklyProgress(state, today, weeks = 4) {
  return Array.from({ length: weeks }, (_, i) => shift(weekStart(today), -7 * i)).flatMap(key => {
    const end = shift(key, 6);
    const target = goalOn(state.goalHistory, end < today ? end : today)?.tasks;
    return target ? [{ key, done: tasksInWeek(state.completionHistory, key), target }] : [];
  });
}