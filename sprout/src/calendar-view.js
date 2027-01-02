import { calendar, isDue } from './recurrence.js';
import {
  classifyDayEvents,
  collectCalendarEvents,
  monthRange,
  shiftPeriod,
  weekRange,
} from './calendar.js';
import { normalizeAvailability, planWeek } from './weekly-planner.js';

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const STATUS_META = {
  overdue: { label: 'Overdue', symbol: '!' },
  'due-today': { label: 'Due today', symbol: '•' },
  upcoming: { label: 'Upcoming', symbol: '◆' },
  scheduled: { label: 'Scheduled', symbol: '○' },
  done: { label: 'Done', symbol: '✓' },
};

const KIND_LABEL = {
  deadline: 'Deadline',
  repeat: 'Repeat',
  planned: 'Weekly plan',
};

let uiState = {
  view: 'month',
  anchor: null,
  selected: null,
};

export function resetCalendarViewState() {
  uiState = { view: 'month', anchor: null, selected: null };
}

function getWeeklyAssignments(state, today) {
  const weekly = state.weekly;
  if (!weekly || !Array.isArray(weekly.availability) || weekly.availability.length !== 7) return [];
  try {
    const plan = planWeek({
      tasks: state.tasks,
      today,
      availability: normalizeAvailability(weekly.availability),
      energy: state.energy,
      energyDate: state.energyDate,
      energyPreferences: weekly.energyPreferences,
      subjectPriorities: weekly.subjectPriorities,
      hist: state.hist,
      focusHistory: state.focusHistory,
      pins: Array.isArray(weekly.pins) ? weekly.pins.filter(p => typeof p?.date === 'string') : [],
      excluded: Array.isArray(weekly.excluded) ? weekly.excluded : [],
    });
    return plan.assignments;
  } catch {
    return [];
  }
}

function dayNumber(dateKey) {
  return String(Number(dateKey.slice(8, 10)));
}

function dayAriaLabel(dateKey, counts, isToday, displayDate, inMonth) {
  const parts = [displayDate(dateKey)];
  if (!inMonth) parts.push('outside current month');
  if (isToday) parts.push('today');
  if (!counts.total) {
    parts.push('no scheduled tasks');
  } else {
    parts.push(`${counts.total} ${counts.total === 1 ? 'task' : 'tasks'}`);
    if (counts.overdue) parts.push(`${counts.overdue} overdue`);
    if (counts.dueToday) parts.push(`${counts.dueToday} due today`);
    if (counts.upcoming) parts.push(`${counts.upcoming} upcoming`);
    if (counts.done) parts.push(`${counts.done} done`);
  }
  return parts.join(', ');
}

function renderStatusBadge(status) {
  const meta = STATUS_META[status] || STATUS_META.scheduled;
  return `<span class="cal-badge cal-s-${status}"><span aria-hidden="true">${meta.symbol}</span> ${meta.label}</span>`;
}

export function mountCalendar(root, state, today, {
  esc,
  displayDate,
  subjectDot,
  say,
  onToggle,
}) {
  if (!calendar(uiState.anchor)) uiState.anchor = today;
  if (!calendar(uiState.selected)) uiState.selected = today;

  const weeklyAssignments = getWeeklyAssignments(state, today);
  const taskMap = new Map();
  for (const task of Array.isArray(state.tasks) ? state.tasks : []) {
    if (Number.isSafeInteger(task?.id)) taskMap.set(task.id, task);
  }

  function renderEventCard(event, { compact = false } = {}) {
    const liveTask = taskMap.get(event.taskId);
    const canToggle = Boolean(
      onToggle &&
      liveTask &&
      !event.projected &&
      event.kind !== 'planned' &&
      isDue(liveTask, today) &&
      (!liveTask.recurrence || event.occurrenceKey) &&
      (!event.done || !liveTask.recurrence || liveTask.completedOn === today)
    );
    const metaParts = [esc(event.subject), `${event.minutes} min`];
    if (event.isDeadline && event.kind !== 'deadline') metaParts.push('Deadline');
    metaParts.push(KIND_LABEL[event.kind] || 'Scheduled');
    if (event.priority === 'high') metaParts.push('High priority');

    if (compact) {
      const check = canToggle
        ? `<input type="checkbox" class="cal-check" data-cal-toggle="${esc(event.taskId)}" data-cal-occ="${esc(event.kind === 'repeat' ? event.occurrenceKey : '')}" ${event.done ? 'checked' : ''} aria-label="Mark ${esc(event.title)} ${event.done ? 'not done' : 'done'}">`
        : '';
      return `<li class="cal-event cal-s-${event.status}">
        <div class="cal-event-top">
          ${check}
          <span class="cal-event-title">${subjectDot(event.subject)}<b class="${event.done ? 'd' : ''}">${esc(event.title)}</b></span>
        </div>
        <div class="cal-event-meta">${renderStatusBadge(event.status)} <span class="mut">${esc(event.subject)} · ${event.minutes} min</span></div>
      </li>`;
    }

    const checkboxId = `cal-c-${event.taskId}-${event.date}-${event.kind}`;
    return `<li class="cal-detail-item cal-s-${event.status}">
      <div class="cal-detail-main">
        ${canToggle
          ? `<input id="${esc(checkboxId)}" type="checkbox" class="cal-check" data-cal-toggle="${esc(event.taskId)}" data-cal-occ="${esc(event.kind === 'repeat' ? event.occurrenceKey : '')}" ${event.done ? 'checked' : ''}>`
          : ''}
        <div class="cal-detail-copy">
          ${canToggle
            ? `<label for="${esc(checkboxId)}">${subjectDot(event.subject)}<b class="${event.done ? 'd' : ''}">${esc(event.title)}</b></label>`
            : `<div>${subjectDot(event.subject)}<b class="${event.done ? 'd' : ''}">${esc(event.title)}</b></div>`}
          <div class="mut cal-detail-meta">${metaParts.join(' · ')}</div>
          ${event.notes ? `<div class="mut cal-detail-meta">📝 ${esc(event.notes)}</div>` : ''}
        </div>
      </div>
      <div class="cal-detail-side">
        ${renderStatusBadge(event.status)}
        ${event.projected ? '<span class="mut cal-proj">Projected</span>' : ''}
      </div>
    </li>`;
  }

  function render() {
    const range = uiState.view === 'week'
      ? weekRange(uiState.anchor)
      : monthRange(uiState.anchor);
    const { byDate, unscheduled, summary } = collectCalendarEvents(state.tasks, {
      start: range.start,
      end: range.end,
      today,
      occurrenceHistory: state.occurrenceHistory,
      weeklyAssignments,
    });

    const periodTitle = uiState.view === 'week'
      ? `${displayDate(range.start)} – ${displayDate(range.end)}`
      : range.label;
    const prevLabel = uiState.view === 'week' ? 'Previous week' : 'Previous month';
    const nextLabel = uiState.view === 'week' ? 'Next week' : 'Next month';

    const selectedDate = calendar(uiState.selected) ? uiState.selected : today;
    const selectedEvents = byDate.get(selectedDate) || [];

    const summaryBar = `<ul class="cal-summary" aria-label="Schedule summary">
      <li><b>${summary.total}</b> scheduled</li>
      <li class="${summary.overdue ? 'cal-sum-overdue' : ''}"><b>${summary.overdue}</b> overdue</li>
      <li class="${summary.dueToday ? 'cal-sum-today' : ''}"><b>${summary.dueToday}</b> due today</li>
      <li class="${summary.upcoming ? 'cal-sum-upcoming' : ''}"><b>${summary.upcoming}</b> upcoming</li>
      <li><b>${summary.unscheduled}</b> undated</li>
    </ul>`;

    const legend = `<div class="cal-legend" aria-label="Status legend">
      ${Object.entries(STATUS_META).map(([key, meta]) =>
        `<span class="cal-badge cal-s-${key}"><span aria-hidden="true">${meta.symbol}</span> ${meta.label}</span>`
      ).join('')}
    </div>`;

    let calendarGrid = '';
    if (uiState.view === 'month') {
      const headers = WEEKDAY_SHORT.map(day => `<div class="cal-dow" role="columnheader">${day}</div>`).join('');
      const cells = range.days.map(({ date, inMonth }) => {
        const events = byDate.get(date) || [];
        const counts = classifyDayEvents(events);
        const isToday = date === today;
        const isSelected = date === selectedDate;
        const classes = ['cal-day'];
        if (!inMonth) classes.push('cal-out');
        if (isToday) classes.push('cal-today');
        if (isSelected) classes.push('cal-selected');
        if (counts.overdue) classes.push('cal-has-overdue');
        else if (counts.dueToday) classes.push('cal-has-today');
        else if (counts.upcoming) classes.push('cal-has-upcoming');

        const preview = events.slice(0, 2).map(ev =>
          `<span class="cal-chip cal-s-${ev.status}">${subjectDot(ev.subject)}<span>${esc(ev.title)}</span></span>`
        ).join('');
        const more = events.length > 2 ? `<span class="cal-more">+${events.length - 2} more</span>` : '';

        const statusFlags = [
          counts.overdue ? `<span class="cal-dot cal-s-overdue" title="${counts.overdue} overdue">!${counts.overdue}</span>` : '',
          counts.dueToday ? `<span class="cal-dot cal-s-due-today" title="${counts.dueToday} due today">•${counts.dueToday}</span>` : '',
          counts.upcoming ? `<span class="cal-dot cal-s-upcoming" title="${counts.upcoming} upcoming">◆${counts.upcoming}</span>` : '',
          counts.done ? `<span class="cal-dot cal-s-done" title="${counts.done} done">✓${counts.done}</span>` : '',
        ].filter(Boolean).join('');

        return `<button type="button" class="${classes.join(' ')}" data-cal-select="${date}" aria-pressed="${isSelected}" ${isToday ? 'aria-current="date"' : ''} aria-label="${esc(dayAriaLabel(date, counts, isToday, displayDate, inMonth))}">
          <span class="cal-day-head">
            <span class="cal-num">${dayNumber(date)}</span>
            ${isToday ? '<span class="cal-today-tag">Today</span>' : ''}
          </span>
          ${statusFlags ? `<span class="cal-flags" aria-hidden="true">${statusFlags}</span>` : ''}
          <span class="cal-chips" aria-hidden="true">${preview}${more}</span>
        </button>`;
      }).join('');

      calendarGrid = `<div class="card cal-month-wrap">
        <div class="cal-month-head" role="row">${headers}</div>
        <div class="cal-month-grid" role="group" aria-label="${esc(range.label)} calendar">${cells}</div>
      </div>`;
    } else {
      const cards = range.days.map(({ date }, i) => {
        const events = byDate.get(date) || [];
        const counts = classifyDayEvents(events);
        const isToday = date === today;
        const isSelected = date === selectedDate;
        const classes = ['card', 'cal-week-day'];
        if (isToday) classes.push('cal-today');
        if (isSelected) classes.push('cal-selected');
        if (counts.overdue) classes.push('cal-has-overdue');

        return `<section class="${classes.join(' ')}" data-cal-day="${date}" aria-labelledby="cal-wd-${date}">
          <button type="button" class="cal-week-head" data-cal-select="${date}" aria-pressed="${isSelected}" ${isToday ? 'aria-current="date"' : ''}>
            <span id="cal-wd-${date}" class="cal-week-name">${WEEKDAY_FULL[i]}${isToday ? ' · Today' : ''}</span>
            <span class="mut cal-week-date">${displayDate(date)}</span>
            <span class="mut cal-week-mins">${counts.total ? `${counts.total} ${counts.total === 1 ? 'task' : 'tasks'} · ${counts.totalMinutes} min` : 'Open day'}</span>
          </button>
          ${events.length
            ? `<ul class="cal-event-list">${events.map(ev => renderEventCard(ev, { compact: true })).join('')}</ul>`
            : '<p class="mut cal-empty">No scheduled tasks</p>'}
        </section>`;
      }).join('');

      calendarGrid = `<div class="cal-week-grid">${cards}</div>`;
    }

    const detailPanel = `<section class="card cal-details" aria-labelledby="cal-detail-title">
      <div class="cal-detail-header">
        <h2 id="cal-detail-title" tabindex="-1">${displayDate(selectedDate)}${selectedDate === today ? ' · Today' : ''}</h2>
        <a class="lnk" href="#/plan">Manage tasks →</a>
      </div>
      ${selectedEvents.length
        ? `<ul class="cal-detail-list">${selectedEvents.map(ev => renderEventCard(ev)).join('')}</ul>`
        : '<p class="mut" style="margin:0">Nothing scheduled for this date. Add a deadline or repeat schedule in <a href="#/plan">My tasks</a>.</p>'}
    </section>`;

    const undatedPanel = unscheduled.length
      ? `<details class="card cal-undated">
          <summary>Tasks without dates (${unscheduled.length})</summary>
          <p class="mut" style="margin:8px 0 10px">These tasks have no deadline, repeat schedule, or weekly plan day yet.</p>
          <ul class="cal-undated-list">${unscheduled.map(task =>
            `<li>${subjectDot(task.subject)}<b>${esc(task.title)}</b> <span class="mut">· ${esc(task.subject)} · ${task.minutes} min</span></li>`
          ).join('')}</ul>
          <a class="lnk" href="#/plan">Add dates in My tasks →</a>
        </details>`
      : '';

    root.innerHTML = `<div class="cal-page">
      <div class="cal-top">
        <div>
          <h1>Study calendar</h1>
          <p class="mut cal-period" id="cal-period-label">${esc(periodTitle)}</p>
        </div>
        <div class="cal-controls">
          <div class="cal-view-switch" role="group" aria-label="Calendar view">
            <button type="button" class="chip" data-cal-view="month" aria-pressed="${uiState.view === 'month'}">Month</button>
            <button type="button" class="chip" data-cal-view="week" aria-pressed="${uiState.view === 'week'}">Week</button>
          </div>
          <div class="cal-nav" role="group" aria-label="Calendar navigation">
            <button type="button" class="b o" data-cal-nav="-1" aria-label="${prevLabel}">← Prev</button>
            <button type="button" class="b o" data-cal-today>Today</button>
            <button type="button" class="b o" data-cal-nav="1" aria-label="${nextLabel}">Next →</button>
          </div>
        </div>
      </div>
      ${summaryBar}
      ${legend}
      ${calendarGrid}
      ${detailPanel}
      ${undatedPanel}
    </div>`;
  }

  root.onclick = event => {
    const viewBtn = event.target.closest('[data-cal-view]');
    if (viewBtn) {
      const nextView = viewBtn.dataset.calView;
      if (nextView === 'week' || nextView === 'month') {
        uiState.view = nextView;
        if (calendar(uiState.selected)) uiState.anchor = uiState.selected;
        render();
        root.querySelector(`[data-cal-view="${nextView}"]`)?.focus();
        say(`Switched to ${nextView} calendar view`);
      }
      return;
    }

    const navBtn = event.target.closest('[data-cal-nav]');
    if (navBtn) {
      const delta = Number(navBtn.dataset.calNav);
      uiState.anchor = shiftPeriod(uiState.anchor, uiState.view, delta);
      const nextRange = uiState.view === 'week' ? weekRange(uiState.anchor) : monthRange(uiState.anchor);
      if (uiState.selected < nextRange.start || uiState.selected > nextRange.end) {
        uiState.selected = uiState.view === 'week' ? nextRange.start : nextRange.firstDay;
      }
      render();
      root.querySelector(`[data-cal-nav="${delta}"]`)?.focus();
      say(`Showing ${uiState.view === 'week' ? `${displayDate(nextRange.start)} to ${displayDate(nextRange.end)}` : nextRange.label}`);
      return;
    }

    if (event.target.closest('[data-cal-today]')) {
      uiState.anchor = today;
      uiState.selected = today;
      render();
      root.querySelector('[data-cal-today]')?.focus();
      say(`Returned to today, ${displayDate(today)}`);
      return;
    }

    const dayBtn = event.target.closest('[data-cal-select]');
    if (dayBtn) {
      const date = dayBtn.dataset.calSelect;
      if (!calendar(date)) return;
      uiState.selected = date;
      if (uiState.view === 'month') uiState.anchor = date;
      render();
      root.querySelector(`[data-cal-select="${date}"]`)?.focus();
      say(`Selected ${displayDate(date)}`);
    }
  };

  root.onchange = event => {
    const input = event.target;
    if (!input.hasAttribute('data-cal-toggle') || !onToggle) return;
    const taskId = Number(input.dataset.calToggle);
    const task = taskMap.get(taskId);
    if (!task) return;
    const occKey = input.dataset.calOcc || '';
    onToggle(task, input.checked, occKey);
  };

  render();
}
