// Pure calendar grid calculation and task grouping helpers.
// Integrates directly with existing task, recurrence, and deadline data without mutation.
import { calendar, localDateKey, nextOccurrence, occurrenceKey, taskDeadline } from './recurrence.js';
import { taskPriority } from './prioritization.js';

export const UPCOMING_DAYS = 3;
const MAX_PROJECTIONS = 62;
const MONTH_FORMAT = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function addDays(dateKey, delta) {
  const date = calendar(dateKey);
  if (!date || !Number.isInteger(delta)) return null;
  date.setUTCDate(date.getUTCDate() + delta);
  if (date.getUTCFullYear() > 9999 || date.getUTCFullYear() < 1) return null;
  return date.toISOString().slice(0, 10);
}

export function diffDays(fromKey, toKey) {
  const from = calendar(fromKey);
  const to = calendar(toKey);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

export function mondayIndex(dateKey) {
  const date = calendar(dateKey);
  return date ? (date.getUTCDay() + 6) % 7 : 0;
}

export function weekRange(anchorKey) {
  const safe = calendar(anchorKey) ? anchorKey : localDateKey(new Date());
  const start = addDays(safe, -mondayIndex(safe));
  const days = [];
  for (let i = 0; i < 7; i++) days.push(addDays(start, i));
  return {
    view: 'week',
    anchor: safe,
    start,
    end: days[6],
    days: days.map(date => ({ date, inMonth: true })),
  };
}

export function monthRange(anchorKey) {
  const safe = calendar(anchorKey) ? anchorKey : localDateKey(new Date());
  const date = calendar(safe);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const firstDay = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
  const lead = mondayIndex(firstDay);
  const trail = 6 - mondayIndex(lastDay);
  const gridStart = addDays(firstDay, -lead);
  const gridEnd = addDays(lastDay, trail);

  const days = [];
  let cursor = gridStart;
  while (cursor && cursor <= gridEnd) {
    days.push({ date: cursor, inMonth: cursor >= firstDay && cursor <= lastDay });
    cursor = addDays(cursor, 1);
  }

  return {
    view: 'month',
    anchor: safe,
    year,
    month,
    label: MONTH_FORMAT.format(new Date(Date.UTC(year, month, 1))),
    firstDay,
    lastDay,
    start: gridStart,
    end: gridEnd,
    days,
  };
}

export function shiftPeriod(anchorKey, view, delta) {
  const safe = calendar(anchorKey) ? anchorKey : localDateKey(new Date());
  const step = Number.isInteger(delta) ? delta : 0;
  if (!step) return safe;
  if (view === 'week') {
    return addDays(safe, step * 7) || safe;
  }
  const date = calendar(safe);
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + step, 1));
  if (target.getUTCFullYear() > 9999 || target.getUTCFullYear() < 1) return safe;
  const maxDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, maxDay));
  return target.toISOString().slice(0, 10);
}

function taskMinutes(task) {
  const parsed = parseInt(task?.m, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 25;
  return Math.min(180, Math.max(5, parsed));
}

function eventStatus(date, today, done, isDeadline) {
  if (done) return 'done';
  const away = diffDays(today, date);
  if (away < 0) return 'overdue';
  if (away === 0) return 'due-today';
  if (isDeadline && away <= UPCOMING_DAYS) return 'upcoming';
  if (away <= UPCOMING_DAYS) return 'upcoming';
  return 'scheduled';
}

const STATUS_RANK = {
  overdue: 0,
  'due-today': 1,
  upcoming: 2,
  scheduled: 3,
  done: 4,
};

const PRIORITY_RANK = {
  high: 0,
  medium: 1,
  low: 2,
};

function compareEvents(a, b) {
  return STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    a.title.localeCompare(b.title);
}

export function collectCalendarEvents(tasks = [], {
  start,
  end,
  today = localDateKey(new Date()),
  occurrenceHistory = [],
  weeklyAssignments = [],
} = {}) {
  const safeToday = calendar(today) ? today : localDateKey(new Date());
  const byDate = new Map();
  const seen = new Set();
  const unscheduled = [];
  const taskById = new Map();
  const assignedDates = new Map();

  for (const row of Array.isArray(weeklyAssignments) ? weeklyAssignments : []) {
    if (!row || typeof row.key !== 'string' || !calendar(row.date)) continue;
    assignedDates.set(row.key, row.date);
  }

  const pushEvent = event => {
    if (!calendar(event.date) || event.date < start || event.date > end) return;
    const dedupeKey = `${event.date}|${event.kind}|${event.taskId}|${event.occurrenceKey || ''}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    if (!byDate.has(event.date)) byDate.set(event.date, []);
    byDate.get(event.date).push(event);
  };

  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || typeof task !== 'object') continue;
    if (Number.isSafeInteger(task.id)) taskById.set(task.id, task);

    const base = {
      taskId: task.id,
      title: String(task.t || 'Untitled task'),
      subject: String(task.s || 'General'),
      minutes: taskMinutes(task),
      priority: taskPriority(task),
      notes: typeof task.notes === 'string' ? task.notes : '',
    };

    const repeatKey = task.recurrence ? occurrenceKey(task) : null;
    const deadline = taskDeadline(task);
    const assigned = repeatKey
      ? assignedDates.get('occ:' + repeatKey)
      : assignedDates.get('task:' + task.id);

    let placed = false;

    if (repeatKey) {
      // Current active or recently completed occurrence.
      if (task.done && calendar(task.completedOn)) {
        pushEvent({
          ...base,
          date: task.completedOn,
          kind: 'repeat',
          occurrenceKey: repeatKey,
          done: true,
          isDeadline: false,
          projected: false,
          status: 'done',
        });
        placed = true;
      } else if (!task.done) {
        pushEvent({
          ...base,
          date: task.scheduledFor,
          kind: 'repeat',
          occurrenceKey: repeatKey,
          done: false,
          isDeadline: Boolean(deadline && deadline === task.scheduledFor),
          projected: false,
          status: eventStatus(task.scheduledFor, safeToday, false, deadline === task.scheduledFor),
        });
        placed = true;
      }

      // If this occurrence has a separate deadline date, show it too.
      if (deadline && (!task.done || deadline !== task.completedOn) && deadline !== task.scheduledFor) {
        pushEvent({
          ...base,
          date: deadline,
          kind: 'deadline',
          occurrenceKey: repeatKey,
          done: Boolean(task.done),
          isDeadline: true,
          projected: false,
          status: eventStatus(deadline, safeToday, Boolean(task.done), true),
        });
        placed = true;
      }

      // Project future occurrences inside the visible window.
      let next = task.done && calendar(task.nextScheduledFor)
        ? task.nextScheduledFor
        : nextOccurrence(task.recurrence, task.scheduledFor, task.scheduledFor);
      let steps = 0;
      while (next && next <= end && steps < MAX_PROJECTIONS) {
        if (next >= start && next !== task.scheduledFor) {
          pushEvent({
            ...base,
            date: next,
            kind: 'repeat',
            occurrenceKey: `${task.id}:${next}`,
            done: false,
            isDeadline: false,
            projected: true,
            status: eventStatus(next, safeToday, false, false),
          });
        }
        next = nextOccurrence(task.recurrence, next, next);
        steps += 1;
      }
      placed = true;
    } else if (deadline) {
      pushEvent({
        ...base,
        date: deadline,
        kind: 'deadline',
        occurrenceKey: '',
        done: Boolean(task.done),
        isDeadline: true,
        projected: false,
        status: eventStatus(deadline, safeToday, Boolean(task.done), true),
      });
      placed = true;
    }

    if (assigned && assigned !== deadline && assigned !== task.scheduledFor) {
      pushEvent({
        ...base,
        date: assigned,
        kind: 'planned',
        occurrenceKey: repeatKey || '',
        done: Boolean(task.done),
        isDeadline: false,
        projected: false,
        status: eventStatus(assigned, safeToday, Boolean(task.done), false),
      });
      placed = true;
    } else if (assigned) {
      placed = true;
    }

    if (!placed && !task.done) {
      unscheduled.push(base);
    }
  }

  // Include completed recurring occurrence snapshots in the visible window.
  for (const record of Array.isArray(occurrenceHistory) ? occurrenceHistory : []) {
    if (!record || !Number.isSafeInteger(record.taskId) || !calendar(record.completedOn)) continue;
    if (record.completedOn < start || record.completedOn > end) continue;
    const live = taskById.get(record.taskId);
    pushEvent({
      taskId: record.taskId,
      title: String(record.title || live?.t || 'Untitled task'),
      subject: String(record.subject || live?.s || 'General'),
      minutes: live ? taskMinutes(live) : 25,
      priority: live ? taskPriority(live) : 'medium',
      notes: '',
      date: record.completedOn,
      kind: 'repeat',
      occurrenceKey: typeof record.key === 'string' ? record.key : '',
      done: true,
      isDeadline: false,
      projected: false,
      status: 'done',
    });
  }

  const summary = {
    total: 0,
    overdue: 0,
    dueToday: 0,
    upcoming: 0,
    completed: 0,
    unscheduled: unscheduled.length,
  };

  for (const [date, list] of byDate) {
    list.sort(compareEvents);
    byDate.set(date, list);
    for (const item of list) {
      summary.total += 1;
      if (item.status === 'overdue') summary.overdue += 1;
      else if (item.status === 'due-today') summary.dueToday += 1;
      else if (item.status === 'upcoming') summary.upcoming += 1;
      else if (item.status === 'done') summary.completed += 1;
    }
  }

  return { byDate, unscheduled, summary };
}

export function classifyDayEvents(events = []) {
  const counts = {
    total: events.length,
    overdue: 0,
    dueToday: 0,
    upcoming: 0,
    scheduled: 0,
    done: 0,
    totalMinutes: 0,
  };
  for (const event of events) {
    counts.totalMinutes += event.minutes || 0;
    if (event.status === 'overdue') counts.overdue += 1;
    else if (event.status === 'due-today') counts.dueToday += 1;
    else if (event.status === 'upcoming') counts.upcoming += 1;
    else if (event.status === 'done') counts.done += 1;
    else counts.scheduled += 1;
  }
  return counts;
}
