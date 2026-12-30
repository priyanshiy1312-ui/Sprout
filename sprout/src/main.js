import "./style.css";
import { recommendations, moveRecommendation, taskPriority, deadlineInfo } from './prioritization.js';
import { taskDeadline, scheduleTask, removeSchedule, localDateKey, rollover, isDue, occurrenceKey, completeOccurrence, undoCompletion } from './recurrence.js';
import { recordCompletion, studyRecommendations } from "./recommendations.js";
import { visibleTasks, plantStage, parseTasks, moveTask, toggleTask, deleteTask } from "./planner.js";
import { loadState, saveState } from "./storage.js";
import {
  DEFAULT_POMODORO, MIN_DURATION, MAX_FOCUS_MINUTES, MAX_BREAK_MINUTES,
  MIN_LONG_BREAK_INTERVAL, MAX_LONG_BREAK_INTERVAL,
  validateDurationInput, normalizePomodoroSettings, newFocusTimer, pauseOrResume, resetTimer,
  recommendedBreakType, switchTimerMode, applyTimerDurations,
  syncTimer, elapsedSessionSeconds, recordFocusSession, sanitizeActiveTimer,
  filterFocusHistory, summarizeFocusHistory,getTaskActualMinutes, formatTime,
} from "./focus-timer.js";
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KEY='sprout.v1',DEF={
  set:{dys:0,size:16,hc:0,rm:0,calm:0,theme:'auto'},
  pomodoro:{...DEFAULT_POMODORO},
  activeTimer:null,
  name:'',
  subs:[],
  time:'Morning',
  energy:null,
  tasks:[],
  hist:[],
  completionHistory:[],
  occurrenceHistory:[],
  focusHistory:[],
  streak:0,
  subjectColors:{}
};
let S=loadState(localStorage,DEF,KEY);
const palette = ['#3976b8','#8b5ca8','#38845b','#b36b25','#b34f70','#237f86','#886b36','#635bc0','#a54b3c','#526b80'];
const subjectKey = subject => String(subject || 'General').trim().toLowerCase() || 'general';
const validColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
 function subjectColor(subject) {
  const key = subjectKey(subject);
  const colors = { ...S.subjectColors };

  const subjects = [...new Set([
    ...S.subs.map(subjectKey),
    ...S.tasks.map(task => subjectKey(task.s)),
    key
  ])];

  const used = new Set(
    Object.values(colors)
      .filter(validColor)
      .map(color => color.toLowerCase())
  );

  for (const name of subjects) {
    if (validColor(colors[name])) continue;

    const distance = (a, b) => {
    const rgb = hex => [1, 3, 5].map(
        i => parseInt(hex.slice(i, i + 2), 16)
    );
    const x = rgb(a);
    const y = rgb(b);
    return Math.sqrt(
        x.reduce((sum, value, i) =>
            sum + (value - y[i]) ** 2, 0)
    );
};

const separation = candidate => used.size
    ? Math.min(...[...used].map(
        existing => distance(candidate, existing)
    ))
    : Infinity;

let color = palette
    .filter(value => !used.has(value))
    .sort((a, b) => separation(b) - separation(a))[0];

    if (!color) {
      let index = used.size;
      do {
        color = '#' + ((index++ * 2654435761 >>> 0)
          & 0xffffff).toString(16).padStart(6, '0');
      } while (used.has(color));
    }

    colors[name] = color;
    used.add(color);
  }

  if (JSON.stringify(S.subjectColors) !== JSON.stringify(colors)) {
  S.subjectColors = colors;
  save();
  }

  return colors[key];
}
function subjectDot(subject) {
  return `<span class="subject-dot" aria-hidden="true" style="--subject-color:${subjectColor(subject)}"></span>`;
}
function subjectColorPanel() {
  const subjects = [...new Map([...S.subs, ...S.tasks.map(task => task.s || 'General')]
    .map(subject => [subjectKey(subject), subject])).values()];
  if (!subjects.length) return '';
  return `<section class="card subject-colors" aria-labelledby="subject-colors-title">
    <h2 id="subject-colors-title">Subject colors</h2>
<button type="button" class="b o" id="reset-subject-colors">Reset default colors</button>
    <p class="mut">Choose a color for each subject. Your choices are saved on this device.</p>
    <div class="subject-color-grid">${subjects.map((subject, i) => `<div class="subject-color-item"><label for="subject-color-${i}">
      <input id="subject-color-${i}" type="color" data-subject-color="${esc(subjectKey(subject))}" value="${subjectColor(subject)}">
      <span>${esc(subject)}</span></label>
<input type="text" maxlength="7"
  data-subject-hex="${esc(subjectKey(subject))}"
  aria-label="${esc(subject)} HEX color"
  value="${subjectColor(subject)}"
  pattern="#[0-9a-fA-F]{6}"></div>`).join('')}</div></section>`;
}

function save(){
  if (S.recommendationOrder && day) S.recommendationOrder = todayPlan().order;
  if (!saveState(localStorage, S, KEY)) $('#err').hidden = false;
}
const SEED=[['Biology','Summarise Chapter 4','Read just the first page of Chapter 4'],['Maths','Practise 5 integration problems','Solve one worked example'],['History','Outline your essay introduction','Write one opening sentence'],['Physics','Review lab notes','Skim your lab notes once'],['English','Annotate the assigned poem','Underline three lines that stand out'],['Chemistry','Make 20 flashcards','Make 5 flashcards'],['CS','Debug assignment 3','Re-read the error message and note one clue']].map(x=>({s:x[0],t:x[1],tiny:x[2],done:false}));
const HIST=[['Mon','Okay',4],['Tue','Great',7],['Wed','Low',2],['Thu','Okay',4],['Fri','Great',6],['Sat','Low',1],['Sun','Okay',3]].map(x=>({d:x[0],e:x[1],n:x[2]}));
const FULL={Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday',Sun:'Sunday'};
const EN={low:{n:2,m:10,t:'Low',ic:'🌙',d:'Running on empty. Show me the tiniest next step.',msg:'Two tiny steps is a full day. Resting counts too.'},okay:{n:4,m:25,t:'Okay',ic:'🌤️',d:'Steady enough. A focused block or two works.',msg:'A steady pace wins. One focus block at a time.'},great:{n:99,m:25,t:'Great',ic:'☀️',d:'Feeling sharp. Bring on the full plan.',msg:'You’re on a roll. Go for the stretch goal if you like.'}};
const rm=()=>S.set.rm||matchMedia('(prefers-reduced-motion: reduce)').matches;
function apply(){const s=S.set,d=document.documentElement;d.style.fontSize=s.size+'px';s.hc?d.setAttribute('data-hc','1'):d.removeAttribute('data-hc');s.theme==='auto'?d.removeAttribute('data-theme'):d.setAttribute('data-theme',s.theme);document.body.classList.toggle('dys',!!s.dys);document.body.classList.toggle('rm',!!s.rm);document.body.classList.toggle('calm',!!s.calm)}
const say=t=>{$('#live').textContent='';setTimeout(()=>$('#live').textContent=t,50)};
let day, midnightTimer;
const eligible = () => S.tasks.filter(task => isDue(task, day));
let expanded = false;
const todayPlan = () => recommendations(S.tasks, S.energy, day, S.recommendationOrder, true);
const shown = (plan = todayPlan()) => visibleTasks(plan.rows, S.energy).map(row => row.task);

function reconcileDay(now = new Date()) {
  const today = localDateKey(now);
  if (day === today) return false;
  day = today;
  const tasks = S.tasks.map(task => rollover(task, day));
  if (S.recommendationOrder || tasks.some((task, i) => task !== S.tasks[i])) {
    S.tasks = tasks;
    save();
  }
  return true;
}

function watchMidnight() {
  clearTimeout(midnightTimer);
  const now = new Date();
  const changed = reconcileDay(now);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  midnightTimer = setTimeout(watchMidnight, midnight - now);
  if (T.on && T.run) tick();
  // Keep an active focus session or an in-progress edit intact.
  if (!changed) return;
  if (location.hash.split('?')[0] === '#/today') draw(true);
  // Refresh only read-only rows. Rebuilding My tasks would discard open forms.
  for (const row of document.querySelectorAll('[data-summary]')) {
    row.innerHTML = planSummary(S.tasks[row.dataset.summary]);
  }
}

function changeCompletion(task, checked, key, now) {
  if (task.done === checked || !isDue(task, day)) return false;
  let activity = task;
  if (task.recurrence) {
    const transition = checked ? completeOccurrence : undoCompletion;
    const result = transition(task, S.occurrenceHistory, day, key);
    if (result.task === task) return false;
    S.tasks[S.tasks.indexOf(task)] = result.task;
    S.occurrenceHistory = result.history;
    // Recommendations deduplicate by ID. Each scheduled date is a distinct activity.
    activity = { id: key, s: task.s };
  } else {
    if (key) return false;
    S.tasks = toggleTask(S.tasks, task.id, checked);
  }
  S.completionHistory = recordCompletion(S.completionHistory, activity, checked, now);
  return true;
}
const stage=()=>plantStage(shown());
const SN=['Seed','Sprout','Seedling','Growing','In full bloom'];
function plant(st,cls){let h=st*30,L='';for(let i=0;i<4;i++)if(st>i){const y=190-i*30,sd=i%2?1:-1,cx=100+sd*22;L+=`<ellipse class="${cls||''}" cx="${cx}" cy="${y}" rx="22" ry="10" fill="var(--leaf)" transform="rotate(${sd*-25} ${cx} ${y})"/>`}
const fl=st===4?`<g class="${cls||''}">${[0,72,144,216,288].map(a=>`<ellipse cx="100" cy="${200-h-16}" rx="8" ry="14" fill="var(--coral)" transform="rotate(${a} 100 ${200-h})"/>`).join('')}<circle cx="100" cy="${200-h}" r="9" fill="#e9b949"/></g>`:'';
return `<svg viewBox="0 0 200 240" role="img" aria-label="Plant at stage ${st+1} of 5: ${SN[st]}"><path d="M68 205h64l-8 30H76z" fill="var(--coral)"/><ellipse cx="100" cy="205" rx="32" ry="7" fill="#6b4a37"/>${st===0?'<ellipse cx="100" cy="198" rx="8" ry="5" fill="#8a6a4f"/>':`<line x1="100" y1="200" x2="100" y2="${200-h}" stroke="var(--btn)" stroke-width="6" stroke-linecap="round"/>`}${L}${fl}</svg>`}
const dots=()=>S.tasks.length?'':'';
/* ---- Views ---- */
const frequencies = { daily: 'Daily', weekly: 'Weekly', weekdays: 'Weekdays', custom: 'Custom days' };
const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
function displayDate(key) {
  const date = new Date(key + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : 'Unknown date';
}

function priorityFields(task = {}) {
  const id = task.id == null ? 'new' : 'edit';
  return `<div class="priority-fields row">
    <label>Priority<select name="priority">
      ${['High', 'Medium', 'Low'].map(label => `<option value="${label.toLowerCase()}"
        ${taskPriority(task) === label.toLowerCase() ? 'selected' : ''}>${label}</option>`).join('')}
    </select></label>
    <label>Deadline (optional)<input type="date" name="deadline" aria-describedby="${id}-hint ${id}-error"
      value="${taskDeadline(task) || ''}"></label>
    <button type="button" class="lnk" data-a="clearDeadline">Clear deadline</button>
  </div><p class="mut" id="${id}-hint">For repeats, priority applies to the series and the deadline applies only to this occurrence.</p>`;
}

function noteField(task = {}) {
  return `<label class="f">Notes (optional)<textarea name="notes" rows="2">${esc(task.notes || '')}</textarea></label>
    <button type="button" class="lnk" data-a="clearNote">Clear note</button>`;
}

function noteSummary(task) {
  return task.notes ? `<span class="schedule">📝 ${esc(task.notes)}</span>` : '';
}

function planSummary(t) {
  const estimated = Number(t.m) || 25;
  const actual = getTaskActualMinutes(S.focusHistory, t.id);
  const difference = actual - estimated;

  const timeComparison = actual > 0
    ? `<br><span class="mut" style="font-size:.875rem">
        Estimated: ${estimated} min · Actual: ${actual} min ·
        ${difference > 0 ? `${difference} min over estimate` :
          difference < 0 ? `${Math.abs(difference)} min under estimate` :
          'Exactly as estimated'}
      </span>`
    : `<br><span class="mut" style="font-size:.875rem">Actual time: Not recorded yet</span>`;

  return `${subjectDot(t.s)}<b>${esc(t.t)}</b>${t.done?' ✓ done':''}<br><span class="mut" style="font-size:.875rem">${esc(t.s)} · ${estimated} min · First step: ${esc(t.tiny)}</span>${timeComparison}${prioritySummary(t)}${scheduleSummary(t)}${noteSummary(t)}`;
}

function prioritySummary(task, info = deadlineInfo(task, day)) {
  const p = taskPriority(task);
  const parts = [p[0].toUpperCase() + p.slice(1) + ' priority'];
  if (info.deadline) {
    const date = displayDate(info.deadline);
    parts.unshift(task.done ? 'Deadline: ' + date :
      info.urgency === 'overdue' ? 'Overdue · ' + date :
      info.urgency === 'today' ? 'Due today' :
      info.urgency === 'soon' ? (info.days === 1 ? 'Due tomorrow' : 'Due in 2 days') :
      'Due ' + date);
  }
  return `<span class="schedule">${parts.join(' · ')}</span>`;
}

function todayList(plan, limit) {
  const { rows, items, order } = plan;
  const low = S.energy === 'low';
  const positions = new Map(items.map((item, i) => [item.key, i]));
  const row = item => {
    const { task: t, key } = item;
    const index = positions.get(key);
    const id = esc(t.id);
    const context = low && !String(t.tiny).includes(t.t) ? t.t + ' · ' + t.s : t.s;
    const move = (direction, disabled) => `<button class="lnk" id="rec-${direction}-${id}"
      data-a="rec-${direction}" data-v="${key}" aria-label="Move ${esc(t.t)} ${direction}"
      ${disabled ? 'disabled' : ''}>${direction === 'up' ? '↑' : '↓'}</button>`;
    return `<li>
      <label for="c${id}"><input type="checkbox" id="c${id}" data-a="tog"
        data-occurrence="${occurrenceKey(t) || ''}" data-v="${id}" ${t.done ? 'checked' : ''}>
        <span>${subjectDot(t.s)}<b class="${t.done ? 'd' : ''}">${esc(low ? t.tiny : t.t)}</b><br>
        <span class="mut">${esc(context)}${t.done ? ' · Done ✓' : ''}</span>
        ${prioritySummary(t, item)}${scheduleSummary(t)}${noteSummary(t)}</span>
      </label>
      <div class="row"><span class="tag">${low ? 10 : item.minutes} min</span>
  ${!t.done ? `<a class="lnk" href="#/focus?task=${encodeURIComponent(t.id)}">Start focus</a>` : ''}
  ${t.done || !key ? '' : move('up', index === 0) + move('down', index === items.length - 1)}
</div>
    </li>`;
  };
  const extra = rows.slice(limit);
  const urgent = extra.filter(item => !item.task.done && item.urgency !== 'later').length;
  return `<div class="row order-bar"><strong>${order ? 'Manual order' : 'Automatic order'}</strong>
    ${order ? '<button class="lnk" id="restore-order" data-a="automatic">Restore automatic order</button>' : ''}
  </div>
  <ul class="tl today-list">${rows.slice(0, limit).map(row).join('')}</ul>
  ${extra.length ? `<button class="b o" id="more-tasks" data-a="more" aria-expanded="${expanded}" aria-controls="extra-tasks">
    ${expanded ? 'Hide' : 'Show'} ${extra.length} more${urgent ? ' · ' + urgent + ' urgent' : ''}
  </button>
  <div id="extra-tasks" ${expanded ? '' : 'hidden'}>
    <p class="mut">Extra tasks are outside today’s progress goal.</p>
    <ul class="tl today-list">${expanded ? extra.map(row).join('') : ''}</ul>
  </div>` : ''}`;
}

function repeatFields(task = {}) {
  const id = task.id == null ? 'new' : 'edit';
  const rule = task.recurrence;
  const start = task.done ? rule?.start || day : task.scheduledFor || day;
  return `<div class="repeat-fields">
    <label for="${id}-repeat">Repeat</label>
    <select id="${id}-repeat" name="frequency" aria-describedby="${id}-error">
      <option value="">Does not repeat</option>
      ${Object.entries(frequencies).map(([key, label]) =>
        `<option value="${key}" ${rule?.frequency === key ? 'selected' : ''}>${label}</option>`).join('')}
    </select>
    <div class="repeat-options" ${rule ? '' : 'hidden'}>
      <label for="${id}-start">Start date</label>
      <input id="${id}-start" type="date" name="start" value="${esc(start)}" aria-describedby="${id}-error">
      <fieldset ${rule?.frequency === 'custom' ? '' : 'hidden'} aria-describedby="${id}-error">
        <legend>Repeat on</legend>
        <div class="row">${[1,2,3,4,5,6,0].map(d => `<label><input type="checkbox" name="days" aria-describedby="${id}-error" value="${d}"
          ${Array.isArray(rule?.days) && rule.days.includes(d) ? 'checked' : ''}>${weekdayNames[d]}</label>`).join('')}</div>
      </fieldset>
    </div>
    <div id="${id}-error" role="alert"></div>
  </div>`;
}

function scheduleSummary(task) {
  if (!task.recurrence) return '';
  if (!occurrenceKey(task)) return '<span class="schedule">Check repeat settings</span>';
  const rule = task.recurrence;
  const label = rule.frequency === 'custom' ? rule.days.map(d => weekdayNames[d]).join(', ') : frequencies[rule.frequency];
  const status = task.done ? 'Next' : task.scheduledFor > day ? 'Upcoming' : task.scheduledFor < day ? 'Overdue' : 'Today';
  return `<span class="schedule">${label} · ${status}: ${displayDate(task.done ? task.nextScheduledFor : task.scheduledFor)}</span>`;
}

function completionLog() {
  if (!S.occurrenceHistory.length) return '';
  return `<details class="card" id="recurring-history">
    <summary>Recurring task history (${S.occurrenceHistory.length})</summary>
    <ol>${S.occurrenceHistory.slice().reverse().map(entry => `<li>
      ${subjectDot(entry.subject)}<b>${esc(entry.title)}</b> · ${esc(entry.subject)}
      <div class="mut">Scheduled ${displayDate(entry.scheduledFor)} · Completed ${displayDate(entry.completedOn)}</div>
    </li>`).join('')}</ol>
  </details>`;
}

const sessionTimeFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
function displaySessionTime(iso) {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? sessionTimeFormat.format(date) : 'Unknown time';
}

function activeFocusMinutes() {
  if (S.pomodoro?.customized) return S.pomodoro.focusMinutes;
  return S.energy && EN[S.energy] ? EN[S.energy].m : DEFAULT_POMODORO.focusMinutes;
}

function activePomodoroOptions() {
  const todayStats = summarizeFocusHistory(S.focusHistory, day);
  return {
    ...normalizePomodoroSettings(S.pomodoro),
    focusMinutes: activeFocusMinutes(),
    completedFocus: todayStats.todaySessions,
  };
}

function persistActiveTimer() {
  if (T && T.on) {
    const { iv, ...snapshot } = T;
    S.activeTimer = sanitizeActiveTimer(snapshot);
  } else {
    S.activeTimer = null;
  }
  save();
}

function recordSessionIfNeeded(status = 'completed') {
  if (!T || T.mode !== 'focus' || T.recorded) return null;
  const now = new Date();
  const result = recordFocusSession(S.focusHistory, T, {
    now,
    dateKey: day,
    energy: S.energy,
    status,
  });
  if (!result.entry) return null;
  S.focusHistory = result.history;
  T = result.timer;
  S._fhcf = false;
  persistActiveTimer();
  const fh = $('#focus-history');
  if (fh) fh.innerHTML = focusHistoryInner();
  return result.entry;
}

function getNotificationStatus() {
  try {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission || 'default';
  } catch {
    return 'unsupported';
  }
}

function focusStatsText() {
  const stats = summarizeFocusHistory(S.focusHistory, day);
  const interval = T.longBreakInterval || S.pomodoro?.longBreakInterval || DEFAULT_POMODORO.longBreakInterval;
  const completed = Number.isInteger(T.completedFocus) ? T.completedFocus : stats.todaySessions;
  const cyclePos = completed % interval;
  const cycleLabel = completed > 0 && cyclePos === 0 ? `${interval}/${interval}` : `${cyclePos}/${interval}`;
  return `Today: ${stats.todaySessions} completed (${stats.todayMinutes} min) · Cycle: ${cycleLabel}`;
}

function formatSessionEntry(entry) {
  const status = entry.status || 'completed';
  const energyLabel = entry.energy && EN[entry.energy] ? ` · ${EN[entry.energy].t} energy` : '';
  const statusLabel = status === 'completed'
    ? 'Completed'
    : status === 'cancelled'
      ? 'Cancelled'
      : 'Interrupted';
  const durationLabel = status === 'completed'
    ? `${entry.durationMinutes}-min focus`
    : `${Math.max(1, Math.round((entry.elapsedSeconds || 60) / 60))} of ${entry.plannedMinutes || entry.durationMinutes}-min focus`;
  return `<li><b>${durationLabel}</b> · <span class="fh-badge fh-${status}">${statusLabel}</span>${energyLabel}<div class="mut">${esc(displaySessionTime(entry.completedAt))}</div></li>`;
}

let fhFilter = { date: '', duration: 'all', status: 'all' };

function focusHistoryInner() {
  const list = Array.isArray(S.focusHistory) ? S.focusHistory : [];
  const stats = summarizeFocusHistory(list, day);
  const header = `<summary>Session history (${stats.allEntries})</summary>`;
  if (!list.length) {
    return `${header}<p class="mut" style="margin:12px 0 0">Completed, interrupted, and cancelled focus sessions will appear here.</p>`;
  }
  const filtered = filterFocusHistory(list, fhFilter);
  const hasFilter = Boolean(fhFilter.date || fhFilter.duration !== 'all' || fhFilter.status !== 'all');
  const filters = `<div class="fh-filters" role="group" aria-label="Filter session history">
    <label for="fh-date">Date<input id="fh-date" type="date" data-fh="date" value="${esc(fhFilter.date)}"></label>
    <label for="fh-duration">Duration<select id="fh-duration" data-fh="duration">
      <option value="all" ${fhFilter.duration === 'all' ? 'selected' : ''}>All lengths</option>
      <option value="short" ${fhFilter.duration === 'short' ? 'selected' : ''}>15 min or less</option>
      <option value="medium" ${fhFilter.duration === 'medium' ? 'selected' : ''}>16–30 min</option>
      <option value="long" ${fhFilter.duration === 'long' ? 'selected' : ''}>Over 30 min</option>
    </select></label>
    <label for="fh-status">Status<select id="fh-status" data-fh="status">
      <option value="all" ${fhFilter.status === 'all' ? 'selected' : ''}>All statuses</option>
      <option value="completed" ${fhFilter.status === 'completed' ? 'selected' : ''}>Completed</option>
      <option value="interrupted" ${fhFilter.status === 'interrupted' ? 'selected' : ''}>Interrupted</option>
      <option value="cancelled" ${fhFilter.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
    </select></label>
    ${hasFilter ? '<button type="button" class="lnk" data-a="fh-reset-filters">Clear filters</button>' : ''}
  </div>`;
  const items = filtered.slice().reverse().slice(0, 20).map(formatSessionEntry).join('');
  const listMarkup = filtered.length
    ? `<ol class="fh-list">${items}</ol>`
    : '<p class="mut" style="margin:8px 0 12px">No sessions match the selected filters.</p>';
  const clearControls = S._fhcf
    ? `<div class="row fh-confirm" role="group" aria-label="Confirm clearing session history">
        <span class="mut">Clear all ${stats.allEntries} recorded sessions?</span>
        <button type="button" class="b c fh-clear" id="fh-confirm-btn" data-a="fh-confirm-clear">Confirm clear</button>
        <button type="button" class="b o fh-clear" data-a="fh-cancel-clear">Cancel</button>
      </div>`
    : `<button type="button" class="b o fh-clear" id="fh-clear-btn" data-a="fh-clear">Clear history</button>`;
  return `${header}
    <p class="mut" style="margin:12px 0 8px">Completed: ${stats.totalSessions} · ${stats.totalMinutes} min focused (Today: ${stats.todaySessions} · ${stats.todayMinutes} min)${stats.interruptedSessions ? ` · ${stats.interruptedSessions} interrupted/cancelled` : ''}</p>
    ${filters}
    ${listMarkup}
    ${clearControls}`;
}

function focusSettingsInner() {
  const p = normalizePomodoroSettings(S.pomodoro);
  const focusVal = activeFocusMinutes();
  const perm = getNotificationStatus();
  const notifyControl = perm === 'unsupported'
    ? '<p class="mut fh-note">Browser notifications are not supported here. In-app alerts stay active.</p>'
    : perm === 'granted'
      ? '<p class="mut fh-note">Browser notifications enabled ✓</p>'
      : perm === 'denied'
        ? '<p class="mut fh-note">Browser notifications blocked in browser settings. In-app alerts stay active.</p>'
        : '<button type="button" class="b o" data-a="notify-perm" id="notify-perm-btn">Enable browser notifications</button>';
  return `<summary>Customize timer</summary>
    <form data-a="pomo-save" class="pomo-form" novalidate>
      <p class="mut fh-note" id="pomo-hint">Whole minutes only. Focus: ${MIN_DURATION}–${MAX_FOCUS_MINUTES}, breaks: ${MIN_DURATION}–${MAX_BREAK_MINUTES}, interval: ${MIN_LONG_BREAK_INTERVAL}–${MAX_LONG_BREAK_INTERVAL} sessions.</p>
      <div class="pomo-grid">
        <label for="pm-focus">Focus (min)<input id="pm-focus" name="focusMinutes" type="number" inputmode="numeric" min="${MIN_DURATION}" max="${MAX_FOCUS_MINUTES}" step="1" value="${focusVal}" aria-describedby="pomo-hint pomo-error" required></label>
        <label for="pm-short">Short break (min)<input id="pm-short" name="shortBreakMinutes" type="number" inputmode="numeric" min="${MIN_DURATION}" max="${MAX_BREAK_MINUTES}" step="1" value="${p.shortBreakMinutes}" aria-describedby="pomo-hint pomo-error" required></label>
        <label for="pm-long">Long break (min)<input id="pm-long" name="longBreakMinutes" type="number" inputmode="numeric" min="${MIN_DURATION}" max="${MAX_BREAK_MINUTES}" step="1" value="${p.longBreakMinutes}" aria-describedby="pomo-hint pomo-error" required></label>
        <label for="pm-interval">Long break after<input id="pm-interval" name="longBreakInterval" type="number" inputmode="numeric" min="${MIN_LONG_BREAK_INTERVAL}" max="${MAX_LONG_BREAK_INTERVAL}" step="1" value="${p.longBreakInterval}" aria-describedby="pomo-hint pomo-error" required></label>
      </div>
      <label class="sw"><input type="checkbox" name="sound" ${p.sound ? 'checked' : ''}> Gentle sound alert on completion</label>
      <div class="row" style="margin-top:4px">${notifyControl}</div>
      <div id="pomo-error" role="alert" class="pomo-err"></div>
      <div class="row" style="margin-top:8px">
        <button class="b" type="submit">Save durations</button>
        <button class="b o" type="button" data-a="pomo-reset">Reset defaults</button>
      </div>
    </form>`;
}

function playCompletionTone() {
  if (!S.pomodoro?.sound) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 523.25;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => ctx.close?.();
  } catch { /* Ignore audio errors in restricted environments. */ }
}

function notifyCompletion(message) {
  say(message);
  const msgEl = $('#fm');
  if (msgEl) {
    msgEl.textContent = message;
    msgEl.classList.add('fm-done');
  }
  playCompletionTone();
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('Sprout', { body: message });
    }
  } catch { /* Ignore notification errors in unsupported contexts. */ }
}

function saveTask(form) {
  const data = new FormData(form);
  const editing = form.dataset.a === 'save';
  if (editing) reconcileDay();
  const previous = editing && S.tasks.find(t => t.id == form.dataset.v);
  const title = data.get('t').trim();
  const error = (field, message) => {
    form.querySelector('[role="alert"]').textContent = message;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };
  if (!title) return error(form.elements.t, 'Enter a task name.');
  if (editing && !previous) return;
  let task = previous ? { ...previous } : { id: freshId(), done: false, m: 25 };
  task.t = title;
  task.s = data.get('s').trim() || 'General';
    const notes = (data.get('notes') || '').trim();
  if (notes) task.notes = notes;
  else delete task.notes;
  if (editing) {
    task.m = Math.min(180, Math.max(5, parseInt(data.get('m'), 10) || 25));
    task.tiny = data.get('tiny').trim() || 'Start with just 10 minutes';
  } else task.tiny = 'Start with just 10 minutes: ' + title;

  const frequency = data.get('frequency');
  const days = data.getAll('days').map(Number);
  const start = data.get('start');
  const rule = task.recurrence;
  const sameDays = frequency !== 'custom' || (Array.isArray(rule?.days) && days.sort().join() === rule.days.join());
  const changed = frequency !== (rule?.frequency || '') || start !== form.elements.start.defaultValue || !sameDays;
  if (editing && changed && form.dataset.occurrence !== (occurrenceKey(task) || ''))
    return error(form.elements.frequency, 'This task rolled over. Cancel and reopen the editor to change its schedule.');
  if (!frequency) {
    task = removeSchedule(task);
  } else {
    if (frequency === 'custom' && !days.length)
      return error(form.querySelector('[name="days"]'), 'Choose at least one day.');
    if (task.done && !task.recurrence)
      return error(form.elements.frequency, 'Mark this task incomplete before adding a schedule.');
    // Pending edits start at the current occurrence, never the series' first completion.
    if (!occurrenceKey(task) || changed)
      task = scheduleTask(task, { frequency, days }, start);
    if (!task) return error(form.elements.start, 'Choose a valid start date.');
    if (!task.done && S.occurrenceHistory.some(entry => entry.key === occurrenceKey(task)))
      return error(form.elements.start, 'Already completed on that date. Choose a later start.');
  }
  const deadline = data.get('deadline') || null;
  const stale = editing && form.dataset.occurrence !== (occurrenceKey(previous) || '');
  if (stale && form.elements.deadline.value !== form.elements.deadline.defaultValue)
    return error(form.elements.deadline, 'This task rolled over. Reopen the editor to set a deadline.');
  task.priority = taskPriority({ priority: data.get('priority') });
  if (!stale) {
    task.deadline = deadline;
    if (form.elements.deadline.validity.badInput || taskDeadline(task) !== deadline)
      return error(form.elements.deadline, task.recurrence
        ? 'Choose a valid deadline on or after ' + displayDate(task.scheduledFor) + ' or clear it.'
        : 'Choose a valid deadline or clear it.');
  }
  if (editing) {
    const oldKey = subjectKey(previous.s);
    const newKey = subjectKey(task.s);

    const oldStillUsed = S.subs.some(s => subjectKey(s) === oldKey)
        || S.tasks.some(t => t !== previous && subjectKey(t.s) === oldKey);

    const newAlreadyUsed = S.subs.some(s => subjectKey(s) === newKey)
        || S.tasks.some(t => t !== previous && subjectKey(t.s) === newKey);

    if (oldKey !== newKey && !oldStillUsed && !newAlreadyUsed
        && !validColor(S.subjectColors[newKey])) {
        S.subjectColors = {
            ...S.subjectColors,
            [newKey]: subjectColor(previous.s)
        };
    }
}
if (editing) S.tasks[S.tasks.indexOf(previous)] = task;
  else S.tasks.push(task);
  S._ed = null;
  save();
  draw(true);
  say(editing ? 'Task updated' : 'Task added');
  $(editing ? '#ed' + task.id : '#single-title')?.focus();
}

const V={
'':()=>`<div class="grid hero"><div><p class="mut" style="font-weight:500">An adaptive study planner</p><h1>Study at the pace your energy allows.</h1><p style="font-size:1.25rem" class="mut">Sprout reshapes your day around how you feel. No guilt-trip task lists, just the right amount for today.</p><div class="row"><button class="b" data-a="demo">Try the demo</button><a class="b o" href="#/onboard">Start fresh</a></div></div><div class="pl" aria-hidden="true"><svg class="sway" viewBox="0 0 200 240" style="max-width:320px">${plant(4).replace(/^<svg[^>]*>/,'').replace('</svg>','')}</svg></div></div>
<section style="margin-top:64px" aria-labelledby="h-how"><h2 id="h-how">How it works</h2><div class="grid g3">${[['Check in','Tell Sprout your energy: Low, Okay or Great. It takes five seconds.'],['Get your plan','Low days show two tiny steps. Great days unlock the full list and a stretch goal.'],['Watch it grow','Every finished task grows your plant through five stages. Gentle feedback, no streak shame.']].map((x,i)=>`<div class="card"><div class="num" aria-hidden="true">${i+1}</div><h3>${x[0]}</h3><p class="mut">${x[1]}</p></div>`).join('')}</div></section>
<section style="margin-top:64px" aria-labelledby="h-a11y"><h2 id="h-a11y">Accessibility is the core, not an add-on</h2><div class="grid g3">${[['Dyslexia-friendly mode','Roomier spacing and an easy-to-read typeface.'],['Your text size','Scale text up or down and it stays that way.'],['High contrast + calm mode','Stronger contrast, and a mode that hides everything non-essential.'],['Reduced motion','Respects your system setting and has its own switch.'],['Keyboard and screen reader ready','Skip link, focus rings, live timer announcements.'],['Never colour alone','Every state also has a label, icon or pattern.']].map(x=>`<div class="card" style="padding:20px"><h3>${x[0]}</h3><p class="mut" style="margin:0">${x[1]}</p></div>`).join('')}</div></section>
<div class="card" style="margin-top:64px;text-align:center"><h2>See it in 30 seconds</h2><p class="mut">Demo mode loads sample tasks and a week of history.</p><button class="b c" data-a="demo">Try the demo</button></div>`,
onboard:()=>{const o=S._ob||0;const body=[`<label class="f" for="nm">What should we call you?</label><input id="nm" type="text" value="${esc(S.name)}" autocomplete="given-name" placeholder="e.g. Alex">`,`<p class="f" style="font-weight:500" id="sl">Which subjects are you studying?</p><div class="row" role="group" aria-labelledby="sl">${['Maths','Biology','Physics','Chemistry','History','English','CS','Economics'].map(s=>`<button class="chip" aria-pressed="${S.subs.includes(s)}" data-a="sub" data-v="${s}">${s}</button>`).join('')}</div>`,`<p class="f" style="font-weight:500" id="tl">When do you like to study?</p><div class="row" role="radiogroup" aria-labelledby="tl">${['Morning','Afternoon','Evening'].map(s=>`<button class="chip" role="radio" aria-checked="${S.time===s}" aria-pressed="${S.time===s}" data-a="time" data-v="${s}">${s}</button>`).join('')}</div>`][o];
return `<div class="card" style="max-width:560px;margin:auto"><p class="mut">Step ${o+1} of 3</p><div class="prog" role="progressbar" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${o+1}" style="margin-bottom:24px"><i style="width:${(o+1)/3*100}%"></i></div><h1 style="font-size:1.75rem">${['Welcome to Sprout','Your subjects','Your best time'][o]}</h1>${body}<div class="row" style="margin-top:32px;justify-content:space-between"><span class="row">${o?'<button class="b o" data-a="back">Back</button>':''}<button class="b" data-a="next">${o===2?'Finish':'Next'}</button></span><a class="lnk" href="#/checkin" data-a="skip">Skip for now</a></div></div>`},
checkin:()=>`<div style="max-width:900px;margin:auto"><h1>${S.name?esc(S.name)+', how’s':'How’s'} your energy today?</h1><p class="mut" style="font-size:1.25rem">Be honest. Sprout will fit the plan to you, not the other way round.</p><div class="big" role="group" aria-label="Energy level">${Object.entries(EN).map(([k,v])=>`<button class="eb" data-a="energy" data-v="${k}"><span class="ic" aria-hidden="true">${v.ic}</span><b>${v.t}</b><span class="mut">${v.d}</span></button>`).join('')}</div></div>`,
today:()=>{const e=S.energy,E=EN[e],plan=todayPlan(),a=shown(plan),dn=a.filter(t=>t.done).length,st=plantStage(a);
const list=a.length?todayList(plan,a.length):`<div class="card" style="text-align:center"><div aria-hidden="true" style="font-size:3rem">🪴</div><h2>Nothing planned yet</h2><p class="mut">Add your first task, or load sample tasks to explore.</p><a class="b" href="#/plan">Add my tasks</a> <button class="b o" data-a="demo">Load demo tasks</button></div>`;
return `<div class="${e==='low'?'low':''}"><div class="row" style="justify-content:space-between"><div><h1>${S.name?'Hi '+esc(S.name)+'. ':''}${E.t==='Low'?'A gentle day':E.t==='Okay'?'A steady day':'A big day'}</h1><p class="mut" style="font-size:1.25rem">${E.msg}</p></div><a class="b o" href="#/checkin">Change energy</a></div>
<div class="grid g2" style="margin-top:16px"><div><div class="row" style="margin-bottom:12px;justify-content:space-between"><h2 style="margin:0;font-size:1.25rem">${e==='low'?'Your tiny steps':'Today’s tasks'}</h2><span aria-hidden="true" class="mut">${dn} of ${a.length} done</span></div><div class="prog" role="progressbar" aria-label="Tasks done" aria-valuemin="0" aria-valuemax="${a.length}" aria-valuenow="${dn}" style="margin-bottom:20px"><i style="width:${a.length?dn/a.length*100:0}%"></i></div>${list}
${a.length&&dn===a.length?'<div class="card" style="margin-top:20px"><h3>Today’s goal complete 🌸</h3><p class="mut" style="margin:0">Your plant is in full bloom. Rest well.</p></div>':''}
<p style="margin-top:16px"><a href="#/plan">Manage, edit or reorder my tasks</a></p>${e!=='low'?`<form data-a="add" class="row" style="margin-top:20px;flex-wrap:nowrap"><label class="sr" for="nt">Add a task</label><input id="nt" type="text" placeholder="Add a task…"><button class="b o" type="submit">Add</button></form>`:''}</div>
<aside class="grid" style="align-content:start"><section class="card ne" aria-labelledby="study-recommendations"><h2 id="study-recommendations" style="font-size:1.25rem">Your study recommendations</h2><ul>${studyRecommendations(plan.rows.map(row => row.task),S.completionHistory,S.hist).map(message=>`<li>${esc(message)}</li>`).join('')}</ul><p class="mut" style="font-size:.875rem">Based on your recorded activity, not measured focus time.</p></section><div class="card pl"><h2 style="font-size:1.25rem">Your plant</h2><div id="pl">${plant(st,rm()?'':(S._ls!==st?'pop':''))}</div><p style="margin:0"><b>${SN[st]}</b> <span class="mut">· stage ${st+1} of 5</span></p></div>
${a.length?`<div class="card"><h3>${e==='low'&&!S.pomodoro?.customized?'One 10-minute step':'Focus block'}</h3><p class="mut">${e==='low'&&!S.pomodoro?.customized?'Just ten minutes. You can stop whenever.':'A customizable Pomodoro timer with breaks and session history.'}</p><a class="b" href="#/focus">Start ${activeFocusMinutes()}-min focus</a></div>`:''}
${e==='great'?`<div class="card ne"><h3>Stretch goal ✨</h3><p class="mut" style="margin:0">Explain one concept out loud in 5 minutes, no notes.</p></div><div class="card ne"><h3>🔥 ${S.streak||1}-day streak</h3><p class="mut" style="margin:0">Low days count too. Showing up is the point.</p></div>`:''}</aside></div></div>`},
focus:()=>`<div class="fs"><div class="fs-inner">
<div class="row pomo-modes" role="group" aria-label="Timer mode">
  <button type="button" class="chip" data-a="tmode" data-v="focus" aria-pressed="true">Focus</button>
  <button type="button" class="chip" data-a="tmode" data-v="shortBreak" aria-pressed="false">Short break</button>
  <button type="button" class="chip" data-a="tmode" data-v="longBreak" aria-pressed="false">Long break</button>
</div>
<p id="mode" class="mut" style="font-size:1.25rem;font-weight:500">Focus time</p>
<div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" fill="none" stroke="var(--sage)" stroke-width="10"/><circle id="rg" cx="100" cy="100" r="90" fill="none" stroke="var(--btn)" stroke-width="10" stroke-linecap="round" stroke-dasharray="565.5" stroke-dashoffset="0"/></svg><div class="in"><div class="tm" id="tm" role="timer" aria-live="off">--:--</div></div></div>
<p id="fstats" class="mut fh-stats"></p>
<p id="fm" class="mut" role="status" aria-live="polite" style="min-height:1.6em;margin-top:12px"></p>
<div class="row fs-actions" style="justify-content:center">
  <button class="b" id="pb" data-a="pause">Pause</button>
  <button class="b o" id="rb" data-a="treset">Reset</button>
  <button class="b o" id="bb" data-a="brk">I need a break</button>
  <a class="b o" id="fb" data-a="tfinish" href="#/today">Finish</a>
</div>
<div class="fs-panels">
  <details class="card fs-panel" id="timer-settings">${focusSettingsInner()}</details>
  <details class="card fs-panel" id="focus-history">${focusHistoryInner()}</details>
</div>
<p class="row" style="justify-content:center;margin-top:16px"><button class="lnk" data-a="ap">Accessibility</button></p>
</div></div>`,
insights:()=>{const H=S.hist;
const focusCard = (() => {
  const list = Array.isArray(S.focusHistory) ? S.focusHistory : [];
  if (!list.length) return '';
  const stats = summarizeFocusHistory(list, day);
  const completedEntries = list.filter(entry =>
  (entry?.status || 'completed') === 'completed'
);
const totalEstimated = completedEntries.reduce((sum, entry) =>
  sum + (Number(entry.plannedMinutes) || 0), 0);
const difference = stats.totalMinutes - totalEstimated;
  return `<div class="card" style="margin-top:24px" id="insights-focus">
    <h2 style="font-size:1.25rem">Focus sessions</h2>
    <p class="mut">${stats.totalSessions} ${stats.totalSessions === 1 ? 'session' : 'sessions'} completed · ${stats.totalMinutes} total minutes focused (Today: ${stats.todaySessions} · ${stats.todayMinutes} min).</p>
    <p class="mut">
  Estimated study time: ${totalEstimated} min ·
  Actual study time: ${stats.totalMinutes} min ·
  ${difference > 0
    ? `${difference} min over estimate`
    : difference < 0
      ? `${Math.abs(difference)} min under estimate`
      : 'Exactly as estimated'}
</p>
    <ol class="fh-list">${list.slice().reverse().slice(0, 10).map(entry => `<li><b>${entry.durationMinutes}-min focus</b> · <span class="mut">${esc(displaySessionTime(entry.completedAt))}</span></li>`).join('')}</ol>
  </div>`;
})();
if(!H.length)return `<div class="card" style="max-width:560px;margin:auto;text-align:center"><div aria-hidden="true" style="font-size:3rem">📈</div><h1 style="font-size:1.75rem">No history yet</h1><p class="mut">Complete a few days with Sprout and patterns appear here.</p><button class="b" data-a="demo">Load demo week</button></div>${focusCard}`;
const mx=Math.max(...H.map(x=>x.n),1),best=H.reduce((a,b)=>b.n>a.n?b:a),low=H.filter(x=>x.e==='Low'),avg=low.length?Math.round(low.reduce((s,x)=>s+x.n,0)/low.length):0,tm=(S.time||'Morning').toLowerCase();
return `<h1>Your week</h1><div class="card"><p style="font-size:1.25rem"><b>You focus best on ${FULL[best.d]} ${tm}s.</b> <span class="mut">${low.length?`Even on Low days you finished about ${avg} tasks. Small steps add up.`:''}</span></p><svg class="chart" viewBox="0 0 420 220" role="img" aria-label="Tasks completed per day: ${H.map(x=>`${x.d} ${x.n} tasks on a ${x.e} day`).join(', ')}" style="width:100%;max-width:640px">${H.map((x,i)=>{const h=x.n/mx*140,X=14+i*58;const fill=x.e==='Great'?'var(--btn)':x.e==='Okay'?'var(--leaf)':'var(--coral)';return `<rect x="${X}" y="${170-h}" width="40" height="${h}" rx="8" fill="${fill}" ${x.e==='Low'?'stroke="var(--ink)" stroke-dasharray="4 3"':''}/><text x="${X+20}" y="${164-h}" text-anchor="middle">${x.n}</text><text x="${X+20}" y="190" text-anchor="middle">${x.d}</text><text x="${X+20}" y="208" text-anchor="middle" style="font-weight:600">${x.e[0]}</text>`}).join('')}</svg><p class="mut" style="font-size:.875rem;margin:8px 0 0">Bars show tasks completed. L = Low, O = Okay, G = Great energy. Low-energy bars have a dashed outline.</p></div>${focusCard}`},
plan:()=>{const ed=S._ed,ib='class="b o" style="padding:0 14px;min-width:48px"';
const row=(t,i)=>ed===t.id?`<li><form data-a="save" data-v="${esc(t.id)}" data-occurrence="${occurrenceKey(t) || ''}" class="task-editor"><label class="f" for="e1">Task</label><input id="e1" name="t" type="text" value="${esc(t.t)}" required><label class="f" for="e2">Subject</label><input id="e2" name="s" type="text" value="${esc(t.s)}"><label class="f" for="e3">Minutes (5 to 180)</label><input id="e3" name="m" type="text" inputmode="numeric" value="${esc(t.m||25)}"><label class="f" for="e4">Tiny first step (shown on Low days)</label><input id="e4" name="tiny" type="text" value="${esc(t.tiny)}">${priorityFields(t)}${noteField(t)}${repeatFields(t)}<div class="row" style="margin-top:8px"><button class="b" type="submit">Save</button><button class="b o" type="button" data-a="cx">Cancel</button></div></form></li>`:`<li style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 16px"><span data-summary="${i}" style="flex:1;min-width:180px">${planSummary(t)}</span><button ${ib} id="u${esc(t.id)}" data-a="up" data-v="${esc(t.id)}" aria-label="Move ${esc(t.t)} up" ${i?'':'disabled'}>↑</button><button ${ib} id="n${esc(t.id)}" data-a="dn" data-v="${esc(t.id)}" aria-label="Move ${esc(t.t)} down" ${i<S.tasks.length-1?'':'disabled'}>↓</button><button ${ib} id="ed${esc(t.id)}" data-a="ed" data-v="${esc(t.id)}" aria-label="Edit ${esc(t.t)}">Edit</button><button ${ib} id="x${esc(t.id)}" data-a="del" data-v="${esc(t.id)}" aria-label="Delete ${esc(t.t)}${t.recurrence?' and stop repeats':''}">Delete${t.recurrence?' and stop repeats':''}</button></li>`;
return `<div style="max-width:760px;margin:auto"><h1>My tasks</h1><p class="mut" style="font-size:1.25rem">Add, edit and reorder your own tasks. Today recommends 2 tasks on Low days and 4 on Okay days. Reordering here keeps your own list separate.</p>
<form class="card single-task" data-a="single">
  <h2>Add a task</h2>
  <div class="row">
    <label>Task<input id="single-title" name="t" type="text" required></label>
    <label>Subject (optional)<input name="s" type="text"></label>
  </div>
  ${priorityFields()}
  ${repeatFields()}
  <button class="b" type="submit">Add task</button>
</form>
<form data-a="bulk" class="card" style="margin-bottom:24px"><label class="f" for="bk">Add several tasks at once</label><p class="mut" style="font-size:.875rem;margin:0 0 8px">One per line. Optional format: <code>Subject: task | minutes | tiny first step</code></p><textarea id="bk" rows="5" placeholder="Maths: Practise integration | 30 | Solve one example&#10;Read chapter 5&#10;History: Revise dates | 20"></textarea><div class="row" style="margin-top:12px"><button class="b" type="submit">Add tasks</button><button class="b o" type="button" data-a="demo">Load demo tasks</button></div></form>
<div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0;font-size:1.25rem">Your tasks (${S.tasks.length})</h2><span class="row"><button class="b o" data-a="rst">Reset progress</button><button class="b o" data-a="clr">${S._cf?'Tap again to delete all':'Clear all'}</button></span></div>
${S.tasks.length?`<ul class="tl">${S.tasks.map(row).join('')}</ul>`:'<div class="card" style="text-align:center"><div aria-hidden="true" style="font-size:3rem">📝</div><h2>No tasks yet</h2><p class="mut" style="margin:0">Paste a few lines above to get started.</p></div>'}
${subjectColorPanel()}
${completionLog()}
<div class="row" style="margin-top:24px"><a class="b o" href="#/onboard">Edit my name, subjects and study time</a><a class="b" href="#/checkin">Back to my day</a></div></div>`},
design:()=>`<div style="max-width:760px;margin:auto"><h1>Design decisions</h1><h2>The problem</h2><p>Students abandon planners because long lists feel like accusations on low-energy days. Guilt leads to avoidance, avoidance leads to quitting.</p><h2>Personas</h2><div class="grid"><div class="card"><h3>Meera, 19, first-year engineering</h3><p class="mut" style="margin:0">Juggles six subjects and variable sleep. Needs permission to do less on bad days without feeling behind.</p></div><div class="card"><h3>Sam, 21, dyslexia, final-year</h3><p class="mut" style="margin:0">Dense screens tire him. Needs adjustable type, spacing and a way to hide clutter.</p></div></div><h2 style="margin-top:32px">Why each choice</h2><ul><li><b>Energy check-in first:</b> the plan follows the person, not the reverse.</li><li><b>Max two tiny steps on Low days:</b> lowers the barrier to starting; whitespace and soft surfaces lower visual load.</li><li><b>A plant, not a score:</b> growth feedback rewards progress without punishing missed days.</li><li><b>Accessibility panel on every page:</b> settings persist and include dyslexia mode, text size, high contrast, reduced motion and calm mode.</li><li><b>Never colour alone:</b> chips show ✓, done tasks show “Done ✓”, chart bars carry letters and patterns.</li><li><b>Your tasks, your words:</b> add many tasks at once, edit any detail and reorder; the top of the list is what appears on Low days.</li><li><b>Focus mode:</b> one number, big and readable; a break button removes the guilt of stopping.</li></ul></div>`
};
/* ---- Router ---- */
let T={on:false},lastStage=0;
const NAVL=[['today','Today'],['plan','My tasks'],['checkin','Check-in'],['insights','Insights'],['design','Design notes']];
function draw(keep){reconcileDay();const r=location.hash.replace('#/','').split('?')[0];let v=V[r]?r:'';if((v==='today'||v==='focus')&&!S.energy){location.replace('#/checkin');return}
const id=keep&&document.activeElement&&document.activeElement.id;clearInterval(T.iv);
if(v==='focus'){
  if(!T.on){
    const restored=sanitizeActiveTimer(S.activeTimer);
    if(restored){
      T=restored;
    }else{
      const opts=activePomodoroOptions();
const params = new URLSearchParams(location.hash.split('?')[1] || '');
const rawTaskId = params.get('task');
const taskId = rawTaskId === null ? undefined : Number(rawTaskId);
const validTaskId = S.tasks.some(task => task.id === taskId) ? taskId : undefined;

T=newFocusTimer(opts.focusMinutes,{
  ...opts,
  taskId: validTaskId,
  nowMs: Date.now()
});
    }
    persistActiveTimer();
  }
}else{
  T={on:false};
}
$('#nav').innerHTML=(v===''||v==='onboard')?`<a href="#/design">Design notes</a><button class="lnk" data-a="ap" aria-haspopup="dialog">♿ Accessibility</button>`:NAVL.map(x=>`<a href="#/${x[0]}" ${x[0]===v?'aria-current="page"':''} class="${x[0]==='insights'||x[0]==='design'?'ne':''}">${x[1]}</a>`).join('')+`<button class="lnk" data-a="ap" aria-haspopup="dialog">♿ Accessibility</button>`;
const draft = keep && v === 'today' && $('#nt')?.value;
$('#main').innerHTML=V[v]();
if (draft && $('#nt')) $('#nt').value = draft;
if(v==='today')S._ls=stage();
if(v==='focus'){
  if(T.run)T=syncTimer(T,Date.now());
  paint();
  if(T.left===0&&!T.recorded){
    tickCompletion();
  }else if(T.run){
    T.iv=setInterval(tick,1000);
    say('Focus timer active');
  }else{
    say('Focus timer paused');
  }
  persistActiveTimer();
}
if(keep){const el=id&&document.getElementById(id);el&&el.focus()}else{window.scrollTo(0,0);$('#main').focus({preventScroll:true})}}
const fmt=formatTime;
function paint(){
  const tm=$('#tm');
  if(!tm)return;
  tm.textContent=fmt(T.left);
  $('#rg').style.strokeDashoffset=565.5*(1-(T.total?T.left/T.total:0));
  $('#pb').textContent=T.run?'Pause':T.left===0?'Restart':'Resume';
  const modeLabel=T.mode==='focus'?'Focus time':T.breakType==='long'?'Long break':'Short break';
  $('#mode').textContent=modeLabel;
  $('#bb').textContent=T.mode==='focus'
    ?(recommendedBreakType(T)==='long'?'Take long break':'I need a break')
    :'Back to focus';
  const activeMode=T.mode==='focus'?'focus':T.breakType==='long'?'longBreak':'shortBreak';
  for(const btn of document.querySelectorAll('[data-a="tmode"]')){
    btn.setAttribute('aria-pressed',String(btn.dataset.v===activeMode));
  }
  const fstats=$('#fstats');
  if(fstats)fstats.textContent=focusStatsText();
}
let lastAnnouncedMinute = null;
function tickCompletion(){
  if(T.mode==='focus'){
    recordSessionIfNeeded('completed');
    const nextKind=recommendedBreakType(T);
    const nextMins=Math.round((nextKind==='long'?T.longBreak:T.shortBreak)/60);
    notifyCompletion(`Focus session complete. Nice work! Ready for a ${nextMins}-minute ${nextKind} break?`);
  }else{
    notifyCompletion('Break over. Ready when you are.');
  }
  clearInterval(T.iv);
  persistActiveTimer();
  paint();
}
function tick(){
  if(!T.run)return;
  T=syncTimer(T,Date.now());
  if(T.left===0){
    lastAnnouncedMinute=null;
    tickCompletion();
    return;
  }
  const mins=Math.floor(T.left/60);
  if(T.left%60===0&&mins>0&&lastAnnouncedMinute!==mins){
    lastAnnouncedMinute=mins;
    say(mins+' minutes left');
  }
  paint();
}
function leaves(x,y){if(rm())return;for(let i=0;i<9;i++){const l=document.createElement('span');l.className='leaf';l.style.cssText=`left:${x}px;top:${y}px;--dx:${(Math.random()-.5)*180}px;--dy:${-40-Math.random()*120}px`;document.body.appendChild(l);setTimeout(()=>l.remove(),950)}}
function panel(){const s=S.set,sw=(k,l)=>`<label class="sw"><input type="checkbox" data-set="${k}" ${s[k]?'checked':''}> ${l}</label>`;$('#apb').innerHTML=sw('dys','Dyslexia-friendly text and spacing')+sw('hc','High contrast')+sw('rm','Reduce motion')+sw('calm','Calm mode (hide non-essential UI)')+`<label class="f" for="sz" style="margin-top:12px">Text size: <span id="szv">${s.size}</span>px</label><input id="sz" type="range" min="14" max="24" step="1" value="${s.size}" data-set="size" style="width:100%;min-height:44px;accent-color:var(--btn)"><label class="f" for="th" style="margin-top:12px">Theme</label><select id="th" data-set="theme">${['auto','light','dark'].map(t=>`<option value="${t}" ${s.theme===t?'selected':''}>${t[0].toUpperCase()+t.slice(1)}</option>`).join('')}</select>`}
function freshId() {
  let id = Date.now();
  for (const task of S.tasks) if (task.id >= id) id = Number(task.id) + 1;
  for (const entry of S.occurrenceHistory) if (entry.taskId >= id) id = Number(entry.taskId) + 1;
  return id;
}
const parse = txt => {
  const id = freshId();
  return parseTasks(txt, () => id);
};
function logDay(d){const k=localDateKey(d);S.hist=S.hist.filter(x=>x.k!==k);S.hist.push({k,d:d.toLocaleDateString('en-US',{weekday:'short'}),e:EN[S.energy].t,n:shown().filter(x=>x.done).length});S.hist=S.hist.slice(-7)}
function demo(){S.recommendationOrder=null;expanded=false;const firstId=freshId();S.completionHistory=[];S.name=S.name||'Alex';S.subs=S.subs.length?S.subs:['Biology','Maths','Physics'];S.tasks=SEED.map((t,i)=>({...t,id:firstId+i}));S.hist=HIST;S.streak=4;S.energy=null;save();location.hash='#/checkin';draw()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;
if(a==='demo')demo();
else if(a==='ap'){panel();$('#ap').showModal()}else if(a==='apx')$('#ap').close();else if(a==='apr'){S.set={...DEF.set};save();apply();panel()}
else if(a==='clearDeadline'){
  const field = b.form.elements.deadline;
  field.value = '';
  field.dispatchEvent(new Event('change', { bubbles: true }));
  field.focus();
}

else if(a==='clearNote'){
  const field = b.form.elements.notes;
  field.value = '';
  field.focus();
}

else if(a==='more'){
  expanded = !expanded;
  draw(true);
}
else if(a==='automatic'){
  S.recommendationOrder = null;
  save();
  draw(true);
  $('.today-list input')?.focus();
  say('Automatic order restored');
}
else if(a==='rec-up'||a==='rec-down'){
  reconcileDay();
  const plan = todayPlan();
  const direction = a === 'rec-up' ? -1 : 1;
  const moved = plan.items.find(item => item.key === v);
  if (!moved) return draw(true);
  S.recommendationOrder = moveRecommendation(plan, v, direction);
  save();
  if (!shown().includes(moved.task)) expanded = true;
  draw(true);
  const button = document.getElementById(b.id);
  if (!button || button.disabled) document.getElementById('c' + moved.task.id)?.focus();
  say('Moved ' + moved.task.t + (direction < 0 ? ' up' : ' down'));
}
else if(a==='energy'){expanded=false;S.energy=v;save();location.hash='#/today'}
else if(a==='up'||a==='dn'){const i=S.tasks.findIndex(x=>x.id==v),j=a==='up'?i-1:i+1;if(j>=0&&j<S.tasks.length){S.tasks=moveTask(S.tasks,v,a==='up'?-1:1);save();draw(true);say('Moved '+(a==='up'?'up':'down'))}}
else if(a==='ed'){S._ed=+v;draw(true);$('#e1').focus()}
else if(a==='cx'){S._ed=null;draw(true)}
else if(a==='del'){const t=S.tasks.find(x=>x.id==v);S.tasks=deleteTask(S.tasks,v);save();draw(true);say('Deleted '+t.t)}
else if(a==='rst'){
  const now = new Date();
  reconcileDay(now);
  for (const task of S.tasks) {
    if (task.recurrence) changeCompletion(task, false, occurrenceKey(task), now);
    else task.done = false;
  }
  if (S.energy && S.hist.some(entry => entry.k === day)) logDay(now);
  save();draw(true);say('Progress reset')
}
else if(a==='clr'){if(S._cf){S.tasks=[];S.recommendationOrder=null;expanded=false;S._cf=false;save();say('All tasks deleted')}else{S._cf=true;say('Tap again to delete all tasks')}draw(true)}
else if(a==='sub'){S.subs=S.subs.includes(v)?S.subs.filter(x=>x!==v):[...S.subs,v];save();draw(true)}
else if(a==='time'){S.time=v;save();draw(true)}
else if(a==='next'){const n=$('#nm');if(n)S.name=n.value.trim();if((S._ob||0)<2){S._ob=(S._ob||0)+1;draw()}else{S._ob=0;save();location.hash=S.tasks.length?'#/checkin':'#/plan'}}
else if(a==='back'){const n=$('#nm');if(n)S.name=n.value.trim();S._ob--;draw()}
else if(a==='skip'){S._ob=0}
else if(a==='pause'){
  if(T.left===0){
    T={...resetTimer(T,Date.now()),run:true};
    T.endsAt=Date.now()+T.left*1000;
    lastAnnouncedMinute=null;
    clearInterval(T.iv);
    T.iv=setInterval(tick,1000);
    const fm=$('#fm');if(fm){fm.textContent='';fm.classList.remove('fm-done')}
    say('Timer restarted');
  }else{
    T=pauseOrResume(T,Date.now());
    clearInterval(T.iv);
    if(T.run)T.iv=setInterval(tick,1000);
    say(T.run?'Timer resumed':'Timer paused');
  }
  persistActiveTimer();
  paint();
}
else if(a==='treset'){
  if(T.mode==='focus'&&!T.recorded&&elapsedSessionSeconds(T)>=1){
    recordSessionIfNeeded('cancelled');
  }
  clearInterval(T.iv);
  T=resetTimer(T,Date.now());
  lastAnnouncedMinute=null;
  persistActiveTimer();
  const fm=$('#fm');if(fm){fm.textContent='';fm.classList.remove('fm-done')}
  say('Timer reset');
  paint();
}
else if(a==='tfinish'){
  if(T.on&&T.run)T=syncTimer(T,Date.now());
  if(T.mode==='focus'&&!T.recorded){
    if(T.left===0)recordSessionIfNeeded('completed');
    else if(elapsedSessionSeconds(T)>=1)recordSessionIfNeeded('interrupted');
  }
  clearInterval(T.iv);
  T={on:false};
  S.activeTimer=null;
  save();
}
else if(a==='tmode'){
  if(T.on&&T.run)T=syncTimer(T,Date.now());
  if(T.mode==='focus'&&v!=='focus'&&!T.recorded&&elapsedSessionSeconds(T)>=1){
    recordSessionIfNeeded(T.left===0?'completed':'interrupted');
  }
  clearInterval(T.iv);
  T=switchTimerMode(T,v,Date.now());
  lastAnnouncedMinute=null;
  T.iv=setInterval(tick,1000);
  persistActiveTimer();
  const fm=$('#fm');if(fm){fm.textContent='';fm.classList.remove('fm-done')}
  const label=v==='focus'?'Focus timer started':v==='longBreak'?'Long break started':'Short break started';
  say(label);
  paint();
}
else if(a==='brk'){
  if(T.on&&T.run)T=syncTimer(T,Date.now());
  const wasFocus=T.mode==='focus';
  if(wasFocus&&!T.recorded&&elapsedSessionSeconds(T)>=1){
    recordSessionIfNeeded(T.left===0?'completed':'interrupted');
  }
  clearInterval(T.iv);
  T=switchTimerMode(T,undefined,Date.now());
  lastAnnouncedMinute=null;
  T.iv=setInterval(tick,1000);
  persistActiveTimer();
  const fm=$('#fm');if(fm){fm.textContent='';fm.classList.remove('fm-done')}
  const mins=Math.round(T.total/60);
  say(wasFocus?`${T.breakType==='long'?'Long':'Short'} break started. ${mins} minutes.`:'Back to focus.');
  paint();
}
else if(a==='pomo-reset'){
  S.pomodoro={...DEFAULT_POMODORO};
  if(T.on){
    T=applyTimerDurations(T,activePomodoroOptions(),Date.now());
    persistActiveTimer();
  }else{
    save();
  }
  const ts=$('#timer-settings');if(ts)ts.innerHTML=focusSettingsInner();
  const fm=$('#fm');if(fm){fm.textContent='Timer durations reset to defaults.';fm.classList.remove('fm-done')}
  say('Timer durations reset to defaults');
  paint();
}
else if(a==='fh-clear'){
  S._fhcf=true;
  const fh=$('#focus-history');if(fh)fh.innerHTML=focusHistoryInner();
  $('#fh-confirm-btn')?.focus();
  say('Confirm clearing all focus session history');
}
else if(a==='fh-confirm-clear'){
  S.focusHistory=[];
  S._fhcf=false;
  fhFilter={date:'',duration:'all',status:'all'};
  save();
  const fh=$('#focus-history');if(fh)fh.innerHTML=focusHistoryInner();
  const fstats=$('#fstats');if(fstats)fstats.textContent=focusStatsText();
  say('Focus session history cleared');
}
else if(a==='fh-cancel-clear'){
  S._fhcf=false;
  const fh=$('#focus-history');if(fh)fh.innerHTML=focusHistoryInner();
  $('#fh-clear-btn')?.focus();
  say('Cancelled clearing history');
}
else if(a==='fh-reset-filters'){
  fhFilter={date:'',duration:'all',status:'all'};
  const fh=$('#focus-history');if(fh)fh.innerHTML=focusHistoryInner();
  $('#fh-date')?.focus();
  say('Session history filters cleared');
}
else if(a==='notify-perm'){
  if(getNotificationStatus()==='unsupported'||!Notification.requestPermission)return;
  try{
    Promise.resolve(Notification.requestPermission()).then(permission=>{
      const ts=$('#timer-settings');if(ts)ts.innerHTML=focusSettingsInner();
      say(permission==='granted'?'Browser notifications enabled':'Browser notifications not enabled');
    }).catch(()=>{
      const ts=$('#timer-settings');if(ts)ts.innerHTML=focusSettingsInner();
      say('Browser notifications not enabled. In-app alerts remain active.');
    });
  }catch{
    say('Browser notifications not enabled. In-app alerts remain active.');
  }
}});
document.addEventListener('change', e => {
  const input = e.target;
  if (input.hasAttribute('data-subject-color')) {
    if (!validColor(input.value)) return;
    S.subjectColors = { ...S.subjectColors, [input.dataset.subjectColor]: input.value };
    save();
    // Update read-only rows without discarding an open task editor or draft.
    for (const row of document.querySelectorAll('[data-summary]')) {
      row.innerHTML = planSummary(S.tasks[row.dataset.summary]);
    }
    const history = $('#recurring-history');
    if (history) {
      const open = history.open;
      history.outerHTML = completionLog();
      $('#recurring-history').open = open;
    }
    say('Subject color updated');
    return;
  }
  if (input.dataset.fh) {
    fhFilter = { ...fhFilter, [input.dataset.fh]: input.value };
    const fh = $('#focus-history');
    if (fh) fh.innerHTML = focusHistoryInner();
    document.getElementById('fh-' + input.dataset.fh)?.focus();
    return;
  }
  if (input.name === 'frequency') {
    const options = input.form.querySelector('.repeat-options');
    options.hidden = !input.value;
    options.querySelector('fieldset').hidden = input.value !== 'custom';
  }
  if (input.form?.querySelector('.repeat-fields')) {
    input.form.querySelector('[role="alert"]').textContent = '';
    input.form.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
  }
  if (input.dataset.a !== 'tog') return;
  const now = new Date();
  reconcileDay(now);
  const task = (expanded ? eligible() : shown()).find(item => item.id == input.dataset.v);
  if (!task || !changeCompletion(task, input.checked, input.dataset.occurrence, now)) {
    draw(true);
    return;
  }
  logDay(now);
  save();
  if (input.checked) {
    const rect = input.getBoundingClientRect();
    leaves(rect.left + 14, rect.top + 14);
  }
  const tasks = shown();
  say(`${task.t} ${input.checked ? 'marked done' : 'marked not done'}. ${tasks.filter(t => t.done).length} of ${tasks.length} tasks complete.`);
  draw(true);
});
document.addEventListener('input',e=>{const t=e.target,k=t.dataset.set;if(!k)return;S.set[k]=t.type==='checkbox'?t.checked:t.type==='range'?+t.value:t.value;if(k==='size')$('#szv').textContent=t.value;save();apply()});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,a=f.dataset.a;
if(a==='add'){const n=parse($('#nt').value);if(!n.length)return;S.tasks.push(...n);save();draw();$('#nt').focus();say('Task added')}
else if(a==='bulk'){const n=parse($('#bk').value);if(!n.length){say('Type at least one task, one per line');$('#bk').focus();return}S.tasks.push(...n);save();draw(true);say(n.length+' tasks added')}
else if(a==='save'||a==='single') saveTask(f);
else if(a==='pomo-save'){
  const errEl=f.querySelector('#pomo-error');
  const setErr=(field,msg)=>{if(errEl)errEl.textContent=msg;field?.setAttribute('aria-invalid','true');field?.focus()};
  for(const el of f.querySelectorAll('[aria-invalid]'))el.removeAttribute('aria-invalid');
  if(errEl)errEl.textContent='';
  const check=(name,min,max,label)=>{
    const el=f.elements[name];
    const res=validateDurationInput(el.value,min,max,label);
    if(res.error){setErr(el,res.error);return null}
    return res.value;
  };
  const focusMinutes=check('focusMinutes',MIN_DURATION,MAX_FOCUS_MINUTES,'Focus duration');
  if(focusMinutes===null)return;
  const shortBreakMinutes=check('shortBreakMinutes',MIN_DURATION,MAX_BREAK_MINUTES,'Short break duration');
  if(shortBreakMinutes===null)return;
  const longBreakMinutes=check('longBreakMinutes',MIN_DURATION,MAX_BREAK_MINUTES,'Long break duration');
  if(longBreakMinutes===null)return;
  const longBreakInterval=check('longBreakInterval',MIN_LONG_BREAK_INTERVAL,MAX_LONG_BREAK_INTERVAL,'Long break interval');
  if(longBreakInterval===null)return;
  const sound=Boolean(f.elements.sound?.checked);
  S.pomodoro=normalizePomodoroSettings({focusMinutes,shortBreakMinutes,longBreakMinutes,longBreakInterval,sound,customized:true});
  if(T.on){
    T=applyTimerDurations(T,activePomodoroOptions(),Date.now());
    persistActiveTimer();
  }else{
    save();
  }
  const fm=$('#fm');if(fm){fm.textContent=`Timer updated: ${focusMinutes}m focus / ${shortBreakMinutes}m short / ${longBreakMinutes}m long.`;fm.classList.remove('fm-done')}
  say('Timer durations saved');
  paint();
}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&T.on&&!$('#ap').open)location.hash='#/today'});
addEventListener('pageshow', watchMidnight);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) watchMidnight();
});
watchMidnight();
addEventListener('hashchange',()=>draw());
S._ed=null;S._cf=false;S._fhcf=false;apply();$('#main').innerHTML='<p role="status" class="mut" style="text-align:center;padding:96px 0"><span aria-hidden="true" style="font-size:3rem;display:block">🌱</span>Planting your garden…</p>';
setTimeout(()=>draw(),rm()?0:400);

document.addEventListener('click', e => {
  if (!e.target.closest('#reset-subject-colors')) return;
  S.subjectColors = {};
  for (const input of document.querySelectorAll('[data-subject-color]')) {
    input.value = subjectColor(input.dataset.subjectColor);
  }
  save();
  for (const row of document.querySelectorAll('[data-summary]')) {
    row.innerHTML = planSummary(S.tasks[row.dataset.summary]);
  }
  const history = $('#recurring-history');
  if (history) {
    const open = history.open;
    history.outerHTML = completionLog();
    $('#recurring-history').open = open;
  }
  say('Default subject colors restored');
});
document.addEventListener('change', e => {
  const input = e.target;
  if (input.hasAttribute('data-subject-hex')) {
    const key = input.dataset.subjectHex;
    if (!validColor(input.value)) {
      input.setAttribute('aria-invalid', 'true');
      const item = input.closest('.subject-color-item');
if (item && !item.querySelector('.subject-color-error')) {
    const message = document.createElement('p');
    message.className = 'subject-color-error';
    message.id = 'color-error-' + Array.from(document.querySelectorAll('[data-subject-hex]')).indexOf(input);
    message.setAttribute('role', 'alert');
    message.textContent = 'Enter a valid HEX color, e.g. #2563eb.';
    item.appendChild(message);
    input.setAttribute('aria-describedby', message.id);
}
say('Invalid color. Enter a six-digit HEX color.');
      return;
    }
    input.removeAttribute('aria-invalid');
    const picker = [...document.querySelectorAll('[data-subject-color]')]
      .find(el => el.dataset.subjectColor === key);
    if (picker) {
      picker.value = input.value.toLowerCase();
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
  if (input.hasAttribute('data-subject-color')) {
    const hex = [...document.querySelectorAll('[data-subject-hex]')]
      .find(el => el.dataset.subjectHex === input.dataset.subjectColor);
    if (hex) {
      hex.value = input.value;
      hex.removeAttribute('aria-invalid');
    }
  }
});

document.addEventListener('click', e => {
  if (!e.target.closest('#reset-subject-colors')) return;
  for (const input of document.querySelectorAll('[data-subject-hex]')) {
    input.value = subjectColor(input.dataset.subjectHex);
    input.removeAttribute('aria-invalid');
  }
});

function clearSubjectColorError(input) {
    if (!input) return;
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    input.closest('.subject-color-item')
        ?.querySelector('.subject-color-error')?.remove();
}

document.addEventListener('change', e => {
    const input = e.target;

    if (input.hasAttribute('data-subject-hex')
        && validColor(input.value)) {
        clearSubjectColorError(input);
    }

    if (input.hasAttribute('data-subject-color')) {
        const hex = [...document.querySelectorAll('[data-subject-hex]')]
            .find(el => el.dataset.subjectHex === input.dataset.subjectColor);
        clearSubjectColorError(hex);
    }
});

document.addEventListener('click', e => {
    if (!e.target.closest('#reset-subject-colors')) return;

    document.querySelectorAll('[data-subject-hex]')
        .forEach(clearSubjectColorError);
});