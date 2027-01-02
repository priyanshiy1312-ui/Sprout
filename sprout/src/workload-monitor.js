// Pure, rule-based workload monitoring and sustainable pacing suggestions.
// Never mutates tasks or progress, and never makes medical or psychological diagnoses.
import { calendar, isDue, localDateKey, occurrenceKey } from './recurrence.js';
import { deadlineInfo } from './prioritization.js';
import { normalizeAvailability, planWeek } from './weekly-planner.js';

export const WORKLOAD_MAX_SNAPSHOTS = 28;
export const WORKLOAD_MAX_DISMISSED = 100;
export const DEFAULT_DAILY_SOFT_LIMIT = 240;
export const LONG_TASK_MINUTES = 90;
export const MIN_REPEAT_DAYS = 2;
export const ENERGY_SOFT_LIMITS = Object.freeze({
  low: 45,
  okay: 150,
  great: 240,
});

function addDays(dateKey, delta) {
  const date = calendar(dateKey);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + delta);
  if (date.getUTCFullYear() > 9999) return null;
  return date.toISOString().slice(0, 10);
}

function diffDays(fromKey, toKey) {
  const from = calendar(fromKey);
  const to = calendar(toKey);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

function taskMinutes(task) {
  const parsed = parseInt(task?.m, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 25;
  return Math.min(180, Math.max(5, parsed));
}

function taskKey(task) {
  if (!task || typeof task !== 'object') return null;
  if (task.recurrence != null) return occurrenceKey(task);
  return Number.isSafeInteger(task.id) ? String(task.id) : null;
}

function cleanCount(value) {
  return Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;
}

function cleanKeyList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) seen.add(item.trim());
  }
  return [...seen].slice(0, 200);
}

export function normalizeWorkloadState(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};

  const dismissed = {};
  if (src.dismissed && typeof src.dismissed === 'object' && !Array.isArray(src.dismissed)) {
    const entries = Object.entries(src.dismissed)
      .filter(([key, value]) => typeof key === 'string' && key.trim() && calendar(value))
      .slice(-WORKLOAD_MAX_DISMISSED);
    for (const [key, value] of entries) dismissed[key.trim()] = value;
  }

  const byDate = new Map();
  if (Array.isArray(src.snapshots)) {
    for (const row of src.snapshots) {
      if (!row || typeof row !== 'object' || !calendar(row.date)) continue;
      byDate.set(row.date, {
        date: row.date,
        plannedCount: cleanCount(row.plannedCount),
        completedCount: cleanCount(row.completedCount),
        plannedMinutes: cleanCount(row.plannedMinutes),
        incompleteKeys: cleanKeyList(row.incompleteKeys),
      });
    }
  }

  const snapshots = [...byDate.values()]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-WORKLOAD_MAX_SNAPSHOTS);

  return { dismissed, snapshots };
}

export function recordDailyWorkload(rawWorkload, tasks = [], today) {
  const current = normalizeWorkloadState(rawWorkload);
  if (!calendar(today)) return current;

  const list = Array.isArray(tasks) ? tasks.filter(t => t && typeof t === 'object') : [];
  const due = list.filter(task => isDue(task, today));
  const completed = due.filter(task => task.done);
  const pending = due.filter(task => !task.done);
  const plannedMinutes = due.reduce((sum, task) => sum + taskMinutes(task), 0);
  const incompleteKeys = pending.map(taskKey).filter(Boolean);

  const next = {
    date: today,
    plannedCount: due.length,
    completedCount: completed.length,
    plannedMinutes,
    incompleteKeys: cleanKeyList(incompleteKeys),
  };

  const snapshots = current.snapshots
    .filter(row => row.date !== today)
    .concat(next)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-WORKLOAD_MAX_SNAPSHOTS);

  return { dismissed: { ...current.dismissed }, snapshots };
}

export function dismissWorkloadSuggestion(rawWorkload, suggestionKey, today = localDateKey(new Date())) {
  const current = normalizeWorkloadState(rawWorkload);
  if (typeof suggestionKey !== 'string' || !suggestionKey.trim()) return current;
  const date = calendar(today) ? today : localDateKey(new Date());
  const nextDismissed = { ...current.dismissed, [suggestionKey.trim()]: date };
  const trimmed = Object.fromEntries(Object.entries(nextDismissed).slice(-WORKLOAD_MAX_DISMISSED));
  return { dismissed: trimmed, snapshots: current.snapshots };
}

export function restoreWorkloadSuggestions(rawWorkload) {
  const current = normalizeWorkloadState(rawWorkload);
  return { dismissed: {}, snapshots: current.snapshots };
}

function findRepeatedlyIncomplete(duePending, snapshots, today) {
  const priorDaysByKey = new Map();
  for (const snap of snapshots) {
    if (snap.date >= today) continue;
    for (const key of snap.incompleteKeys) {
      if (!priorDaysByKey.has(key)) priorDaysByKey.set(key, new Set());
      priorDaysByKey.get(key).add(snap.date);
    }
  }

  const flagged = [];
  for (const task of duePending) {
    const key = taskKey(task);
    if (!key) continue;
    const priorDays = priorDaysByKey.get(key)?.size || 0;
    const info = deadlineInfo(task, today);
    const deadlineOverdueDays = info.deadline && info.days < 0 ? Math.abs(Math.round(info.days)) : 0;
    const repeatOverdueDays = task.recurrence && calendar(task.scheduledFor) && task.scheduledFor < today
      ? diffDays(task.scheduledFor, today)
      : 0;

    let reason = null;
    let daysIncomplete = 0;

    if (priorDays >= MIN_REPEAT_DAYS) {
      reason = 'carryover';
      daysIncomplete = priorDays + 1;
    } else if (deadlineOverdueDays >= MIN_REPEAT_DAYS) {
      reason = 'overdue-deadline';
      daysIncomplete = deadlineOverdueDays;
    } else if (repeatOverdueDays >= MIN_REPEAT_DAYS) {
      reason = 'overdue-repeat';
      daysIncomplete = repeatOverdueDays;
    }

    if (reason) {
      flagged.push({
        key,
        id: task.id,
        title: String(task.t || 'Untitled task'),
        subject: String(task.s || 'General'),
        minutes: taskMinutes(task),
        daysIncomplete,
        reason,
      });
    }
  }

  return flagged.sort((a, b) => b.daysIncomplete - a.daysIncomplete || a.title.localeCompare(b.title));
}

function gatherDailyCompletions(completionHistory, occurrenceHistory, today) {
  const idsByDate = new Map();
  const add = (date, id) => {
    if (!calendar(date) || date > today || !id) return;
    if (!idsByDate.has(date)) idsByDate.set(date, new Set());
    idsByDate.get(date).add(id);
  };

  for (const entry of Array.isArray(completionHistory) ? completionHistory : []) {
    if (typeof entry?.id !== 'string' || !entry.id.trim() || typeof entry.at !== 'string') continue;
    const parsed = new Date(entry.at);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== entry.at) continue;
    const dateKey = localDateKey(parsed);
    add(dateKey, entry.id.trim());
  }

  for (const entry of Array.isArray(occurrenceHistory) ? occurrenceHistory : []) {
    if (typeof entry?.key !== 'string' || !calendar(entry.completedOn)) continue;
    add(entry.completedOn, entry.key);
  }

  return idsByDate;
}

function analyzeConsistency(completionHistory, occurrenceHistory, hist, focusHistory, today) {
  const dailyMap = gatherDailyCompletions(completionHistory, occurrenceHistory, today);
  const recentStart = addDays(today, -6);
  const previousStart = addDays(today, -13);
  const previousEnd = addDays(today, -7);

  let recentCompleted = 0;
  let recentActive = 0;
  let previousCompleted = 0;
  let previousActive = 0;

  for (const [date, ids] of dailyMap) {
    if (date >= recentStart && date <= today) {
      recentCompleted += ids.size;
      if (ids.size > 0) recentActive += 1;
    } else if (date >= previousStart && date <= previousEnd) {
      previousCompleted += ids.size;
      if (ids.size > 0) previousActive += 1;
    }
  }

  // Analyze focus session interruptions within the last 7 days.
  const recentFocus = (Array.isArray(focusHistory) ? focusHistory : []).filter(item =>
    item?.mode === 'focus' && calendar(item.date) && item.date >= recentStart && item.date <= today
  );
  const interruptedFocus = recentFocus.filter(item =>
    item.status === 'interrupted' || item.status === 'cancelled'
  ).length;
  const focusInterruptedRatio = recentFocus.length >= 4
    ? interruptedFocus / recentFocus.length
    : null;

  let status = 'insufficient-history';
  let source = 'none';

  const hasTwoWeekCompletions = previousActive >= 2 || previousCompleted >= 4;
  if (hasTwoWeekCompletions) {
    source = 'completions';
    if (recentCompleted <= Math.floor(previousCompleted * 0.5) || previousActive - recentActive >= 2) {
      status = 'dropped';
    } else if (recentCompleted >= Math.ceil(previousCompleted * 1.3) && recentActive >= previousActive) {
      status = 'improving';
    } else {
      status = 'steady';
    }
  } else {
    const datedHist = (Array.isArray(hist) ? hist : [])
      .filter(row => row && calendar(row.k) && row.k <= today && Number.isFinite(row.n) && row.n >= 0)
      .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));

    if (datedHist.length >= 6) {
      source = 'daily-history';
      const split = Math.floor(datedHist.length / 2);
      const prevSlice = datedHist.slice(0, split);
      const recSlice = datedHist.slice(split);
      previousCompleted = prevSlice.reduce((sum, row) => sum + row.n, 0);
      previousActive = prevSlice.filter(row => row.n > 0).length;
      recentCompleted = recSlice.reduce((sum, row) => sum + row.n, 0);
      recentActive = recSlice.filter(row => row.n > 0).length;

      if (previousCompleted >= 4 && recentCompleted <= Math.floor(previousCompleted * 0.5)) {
        status = 'dropped';
      } else if (previousCompleted > 0 && recentCompleted >= Math.ceil(previousCompleted * 1.3)) {
        status = 'improving';
      } else {
        status = 'steady';
      }
    }
  }

  return {
    status,
    source,
    recentCompleted,
    recentActive,
    previousCompleted,
    previousActive,
    focusRecentCount: recentFocus.length,
    focusInterruptedCount: interruptedFocus,
    focusInterruptedRatio,
  };
}

function analyzeWeeklyCapacity({ tasks, weekly, hist, focusHistory, energy, today }) {
  const empty = {
    todayCapacity: null,
    overCapacityDays: [],
    unscheduledCapacity: [],
    tooLarge: [],
  };

  if (!weekly || !Array.isArray(weekly.availability) || weekly.availability.length !== 7) {
    return empty;
  }

  try {
    const availability = normalizeAvailability(weekly.availability);
    const todayDate = calendar(today);
    const weekdayIndex = (todayDate.getUTCDay() + 6) % 7;
    const todayCapacity = availability[weekdayIndex] > 0 ? availability[weekdayIndex] : null;

    const plan = planWeek({
      tasks,
      today,
      availability,
      energy,
      energyDate: today,
      energyPreferences: weekly.energyPreferences,
      subjectPriorities: weekly.subjectPriorities,
      hist,
      focusHistory,
      pins: Array.isArray(weekly.pins) ? weekly.pins.filter(p => typeof p?.date === 'string') : [],
      excluded: Array.isArray(weekly.excluded) ? weekly.excluded : [],
    });

    const overCapacityDays = plan.days.filter(day => day.date >= today && day.minutes > day.capacity);
    const unscheduledCapacity = plan.unscheduled.filter(item => item.reason === 'capacity');
    const tooLarge = plan.unscheduled.filter(item => item.reason === 'too-large');

    return { todayCapacity, overCapacityDays, unscheduledCapacity, tooLarge };
  } catch {
    return empty;
  }
}

function summarizeTaskNames(items, max = 3) {
  const shown = items.slice(0, max).map(item => item.title);
  const rest = items.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', ');
}

export function analyzeWorkload(input = {}) {
  const today = calendar(input.today) ? input.today : localDateKey(new Date());
  const tasks = Array.isArray(input.tasks) ? input.tasks.filter(t => t && typeof t === 'object') : [];
  const completionHistory = Array.isArray(input.completionHistory) ? input.completionHistory : [];
  const occurrenceHistory = Array.isArray(input.occurrenceHistory) ? input.occurrenceHistory : [];
  const hist = Array.isArray(input.hist) ? input.hist : [];
  const focusHistory = Array.isArray(input.focusHistory) ? input.focusHistory : [];
  const energy = typeof input.energy === 'string' && Object.hasOwn(ENERGY_SOFT_LIMITS, input.energy)
    ? input.energy
    : null;
  const workload = normalizeWorkloadState(input.workload);

  const due = tasks.filter(task => isDue(task, today));
  const completed = due.filter(task => task.done);
  const pending = due.filter(task => !task.done);
  const plannedMinutes = due.reduce((sum, task) => sum + taskMinutes(task), 0);
  const pendingMinutes = pending.reduce((sum, task) => sum + taskMinutes(task), 0);
  const completionRate = due.length > 0 ? completed.length / due.length : null;

  const deadlineDueMinutes = pending
    .filter(task => {
      const info = deadlineInfo(task, today);
      return info.urgency === 'overdue' || info.urgency === 'today';
    })
    .reduce((sum, task) => sum + taskMinutes(task), 0);

  const longTasks = pending
    .filter(task => taskMinutes(task) >= LONG_TASK_MINUTES)
    .map(task => ({
      key: taskKey(task) || String(task.t || ''),
      id: task.id,
      title: String(task.t || 'Untitled task'),
      subject: String(task.s || 'General'),
      minutes: taskMinutes(task),
    }));

  // Historical aggregates using real dated records.
  const realHistDays = hist.filter(row =>
    row && calendar(row.k) && row.k <= today && Number.isFinite(row.n) && row.n >= 0
  );
  const avgCompletedPerDay = realHistDays.length >= 2
    ? realHistDays.reduce((sum, row) => sum + row.n, 0) / realHistDays.length
    : null;

  const priorSnapshots = workload.snapshots.filter(row => row.date <= today);
  const snapshotPlanned = priorSnapshots.reduce((sum, row) => sum + row.plannedCount, 0);
  const snapshotCompleted = priorSnapshots.reduce((sum, row) => sum + row.completedCount, 0);
  const avgCompletionRate = priorSnapshots.length >= 2 && snapshotPlanned > 0
    ? snapshotCompleted / snapshotPlanned
    : null;

  const repeatedlyIncomplete = findRepeatedlyIncomplete(pending, workload.snapshots, today);
  const weeklyCapacity = analyzeWeeklyCapacity({
    tasks,
    weekly: input.weekly,
    hist,
    focusHistory,
    energy,
    today,
  });
  const consistency = analyzeConsistency(completionHistory, occurrenceHistory, hist, focusHistory, today);

  const energyLimit = energy ? ENERGY_SOFT_LIMITS[energy] : DEFAULT_DAILY_SOFT_LIMIT;
  const dailyThresholdMinutes = weeklyCapacity.todayCapacity ?? energyLimit;

  const allSuggestions = [];

  // 1. Planned vs completed balance.
  if (priorSnapshots.length >= 2 && snapshotPlanned >= 4 && avgCompletionRate !== null && avgCompletionRate < 0.5) {
    const pct = Math.round(avgCompletionRate * 100);
    allSuggestions.push({
      id: `planned-ratio:${priorSnapshots.length}:${snapshotCompleted}/${snapshotPlanned}`,
      category: 'workload',
      severity: 'gentle',
      title: 'Your planned list may be a bit full',
      message: `Across your last ${priorSnapshots.length} recorded days, ${snapshotCompleted} of ${snapshotPlanned} planned tasks (${pct}%) were completed.`,
      suggestion: 'Try trimming your daily plan closer to what usually fits, or shifting flexible tasks to another day.',
      action: { label: 'Open weekly plan', href: '#/week' },
      items: [],
    });
  } else if (
    avgCompletedPerDay !== null &&
    avgCompletedPerDay >= 0.5 &&
    pending.length >= Math.max(6, Math.ceil(avgCompletedPerDay * 2.5))
  ) {
    const bucket = Math.floor(pending.length / 2) * 2;
    allSuggestions.push({
      id: `backlog-pace:${bucket}`,
      category: 'redistribution',
      severity: 'gentle',
      title: 'Consider spreading tasks out',
      message: `You have ${pending.length} pending tasks right now, compared with an average of ${avgCompletedPerDay.toFixed(1)} completed tasks per recorded day.`,
      suggestion: 'Moving non-urgent items across upcoming days in your Weekly plan can keep today calm and achievable.',
      action: { label: 'Open weekly plan', href: '#/week' },
      items: [],
    });
  }

  // 2. Repeatedly incomplete tasks.
  if (repeatedlyIncomplete.length > 0) {
    const keys = repeatedlyIncomplete.map(item => item.key).sort().join(',');
    const count = repeatedlyIncomplete.length;
    allSuggestions.push({
      id: `incomplete:${keys}`,
      category: 'incomplete',
      severity: 'gentle',
      title: count === 1 ? 'One task has been carrying over' : `${count} tasks have been carrying over`,
      message: `${summarizeTaskNames(repeatedlyIncomplete)} ${count === 1 ? 'has' : 'have'} remained incomplete across multiple days or past scheduled dates.`,
      suggestion: 'You could shrink these into a 10-minute starter step, update their dates, or set aside any that are no longer a priority.',
      action: { label: 'Review my tasks', href: '#/plan' },
      items: repeatedlyIncomplete.slice(0, 5),
    });
  }

  // 3. Excessive scheduled duration (today's due load or weekly capacity conflicts).
  const weeklyOverflowCount = weeklyCapacity.unscheduledCapacity.length + weeklyCapacity.tooLarge.length;
  if (weeklyCapacity.overCapacityDays.length > 0 || weeklyOverflowCount > 0) {
    const details = weeklyOverflowCount > 0
      ? `${weeklyOverflowCount} ${weeklyOverflowCount === 1 ? 'task does' : 'tasks do'} not fit within your available minutes this week.`
      : `${weeklyCapacity.overCapacityDays.length} upcoming ${weeklyCapacity.overCapacityDays.length === 1 ? 'day is' : 'days are'} scheduled beyond your available time.`;
    allSuggestions.push({
      id: `duration-week:${weeklyCapacity.overCapacityDays.length}:${weeklyOverflowCount}`,
      category: 'duration',
      severity: 'attention',
      title: 'This week’s schedule looks tightly packed',
      message: details,
      suggestion: 'Redistributing a few tasks to lighter days or increasing rest room can make the week feel steadier.',
      action: { label: 'Adjust weekly plan', href: '#/week' },
      items: [],
    });
  } else if (deadlineDueMinutes > dailyThresholdMinutes) {
    const bucket = Math.round(deadlineDueMinutes / 30) * 30;
    const context = weeklyCapacity.todayCapacity
      ? `your ${weeklyCapacity.todayCapacity}-min availability today`
      : energy
        ? `a ${dailyThresholdMinutes}-min ${energy}-energy target`
        : `a ${dailyThresholdMinutes}-min daily guide`;
    allSuggestions.push({
      id: `duration-deadline:${bucket}:${dailyThresholdMinutes}`,
      category: 'duration',
      severity: 'attention',
      title: 'Today’s scheduled time looks heavy',
      message: `Pending tasks due today or overdue total ${deadlineDueMinutes} min, which is above ${context}.`,
      suggestion: 'Pick one or two top priorities first and consider rescheduling anything flexible to give yourself breathing room.',
      action: { label: 'Open weekly plan', href: '#/week' },
      items: [],
    });
  } else if (pendingMinutes > DEFAULT_DAILY_SOFT_LIMIT) {
    const bucket = Math.round(pendingMinutes / 30) * 30;
    allSuggestions.push({
      id: `duration-total:${bucket}`,
      category: 'duration',
      severity: 'gentle',
      title: 'A lot of study time is queued up',
      message: `Your pending tasks add up to ${pendingMinutes} min (${(pendingMinutes / 60).toFixed(1)} hours).`,
      suggestion: 'You do not need to finish everything today—spreading blocks across the week keeps learning sustainable.',
      action: { label: 'Open weekly plan', href: '#/week' },
      items: [],
    });
  }

  // 4. Long single study blocks.
  if (longTasks.length > 0) {
    const keys = longTasks.map(item => item.key).sort().join(',');
    const count = longTasks.length;
    allSuggestions.push({
      id: `long-tasks:${keys}`,
      category: 'duration',
      severity: 'info',
      title: count === 1 ? 'One long study block ahead' : `${count} long study blocks ahead`,
      message: `${summarizeTaskNames(longTasks)} ${count === 1 ? 'is' : 'are'} planned for ${LONG_TASK_MINUTES} minutes or more in one stretch.`,
      suggestion: 'Splitting long tasks into smaller sessions with short breaks in between can make them feel lighter to start.',
      action: { label: 'Review my tasks', href: '#/plan' },
      items: longTasks.slice(0, 5),
    });
  }

  // 5. Consistency change.
  if (consistency.status === 'dropped') {
    allSuggestions.push({
      id: `consistency-drop:${consistency.recentCompleted}:${consistency.previousCompleted}`,
      category: 'consistency',
      severity: 'gentle',
      title: 'Your recent pace has been lighter',
      message: `Completed tasks moved from ${consistency.previousCompleted} (${consistency.previousActive} active days) in the earlier window to ${consistency.recentCompleted} (${consistency.recentActive} active days) recently.`,
      suggestion: 'Paces naturally ebb and flow. Choosing smaller daily goals or focusing on one easy win can help you stay comfortable.',
      action: { label: 'Check in on energy', href: '#/checkin' },
      items: [],
    });
  }

  // 6. Focus session interruption pattern.
  if (consistency.focusInterruptedRatio !== null && consistency.focusInterruptedRatio >= 0.5) {
    allSuggestions.push({
      id: `focus-pacing:${consistency.focusInterruptedCount}:${consistency.focusRecentCount}`,
      category: 'pacing',
      severity: 'info',
      title: 'Shorter focus blocks might fit better',
      message: `${consistency.focusInterruptedCount} of your last ${consistency.focusRecentCount} focus sessions ended early.`,
      suggestion: 'Experimenting with shorter focus intervals or slightly longer breaks in your timer settings could feel more sustainable.',
      action: { label: 'Adjust timer', href: '#/focus' },
      items: [],
    });
  }

  const dismissedKeys = Object.keys(workload.dismissed);
  const suggestions = allSuggestions.filter(item => !Object.hasOwn(workload.dismissed, item.id));
  const dismissedCount = allSuggestions.length - suggestions.length;
  const hasSufficientHistory =
    realHistDays.length >= 2 ||
    priorSnapshots.length >= 2 ||
    consistency.status !== 'insufficient-history';

  return {
    hasSufficientHistory,
    today,
    summary: {
      plannedCount: due.length,
      completedCount: completed.length,
      pendingCount: pending.length,
      plannedMinutes,
      pendingMinutes,
      completionRate,
    },
    historical: {
      recordedDays: realHistDays.length,
      avgCompletedPerDay,
      avgCompletionRate,
      snapshotDays: priorSnapshots.length,
    },
    repeatedlyIncomplete,
    durationAlerts: {
      dailyThresholdMinutes,
      pendingDueMinutes: pendingMinutes,
      deadlineDueMinutes,
      weeklyOverCapacityDays: weeklyCapacity.overCapacityDays,
      weeklyUnscheduledCount: weeklyOverflowCount,
      longTasks,
    },
    consistency,
    suggestions,
    allSuggestions,
    dismissedCount,
    dismissedKeys,
  };
}
