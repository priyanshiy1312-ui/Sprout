import "./style.css";
import { quoteForToday } from "./quotes.js";
import { mountWeek } from './weekly-view.js';
 feat/24-study-goals
import { mountGoals } from './goals-view.js';

import {
  achievementProgress,
  newlyEarnedBadges,
  normalizeEarnedBadges,
  currentWeekStart,
  weeklyPlanProgress,
} from './achievements.js';

import { mountCalendar } from './calendar-view.js';
import { analyzeStudyPatterns } from './study-patterns.js';

import { recommendations, moveRecommendation, taskPriority, deadlineInfo } from './prioritization.js';
import { taskDeadline, scheduleTask, removeSchedule, localDateKey, rollover, isDue, occurrenceKey, completeOccurrence, undoCompletion } from './recurrence.js';
import { recordCompletion, studyRecommendations } from "./recommendations.js";
import {
  visibleTasks,
  plantStage,
  parseTasks,
  moveTask,
  toggleTask,
  deleteTask,
  filterAndSortTasks,
  taskKey,
  findDuplicateTasks
} from "./planner.js";
 feat/estimated-vs-actual-time

 import {
  normalizeActualMinutes,
    compareTaskTime,
    formatDifference,
    summarizeTimeUsage,
} from "./time-comparison.js";


 

import { getBrowserStorage, loadState, saveState } from "./storage.js";

feature/study-pattern-prediction

import { getBrowserStorage, loadState, saveState } from "./storage.js";


import { getBrowserStorage, loadState, saveState } from "./storage.js";


import { initCloudSync } from "./account.js";

import { createStudyBackup, importStudyBackup } from "./data-backup.js";

import {
  DEFAULT_POMODORO, MIN_DURATION, MAX_FOCUS_MINUTES, MAX_BREAK_MINUTES,
  MIN_LONG_BREAK_INTERVAL, MAX_LONG_BREAK_INTERVAL,
  validateDurationInput, normalizePomodoroSettings, newFocusTimer, pauseOrResume, resetTimer,
  recommendedBreakType, switchTimerMode, applyTimerDurations,
  syncTimer, elapsedSessionSeconds, recordFocusSession, sanitizeActiveTimer,
  filterFocusHistory, summarizeFocusHistory, formatTime,
} from "./focus-timer.js";
import { weeklySubjectStats, formatStudyTime } from "./subject-stats.js";
import { MAX_REMIND_MINUTES, normalizeReminder, trackFocus, shouldRemind, dismissReminder } from "./break-reminder.js";
import {
  MIN_AVAILABLE_HOURS, MAX_AVAILABLE_HOURS, MAX_GOALS_LENGTH,
  validateRequirements, generateStudyPlan, planItemsToTasks,
} from "./ai-planner.js";
import {
  analyzeWorkload, normalizeWorkloadState, recordDailyWorkload,
  dismissWorkloadSuggestion, restoreWorkloadSuggestions,
} from "./workload-monitor.js";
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
  earnedBadges:[],
  demoMode:false,
  occurrenceHistory:[],
  focusHistory:[],
 feat/24-study-goals
    goalHistory:[],

  workload:{dismissed:{},snapshots:[]},

  streak:0,
  subjectColors:{}
};
 feat/estimated-vs-actual-time

 feature/study-pattern-prediction



const storage = getBrowserStorage();
let S = loadState(storage, DEF, KEY, (reason) => {
  const error = $('#err');
  error.textContent = reason === 'corrupt'
    ? 'Your saved data could not be read. Default data has been loaded.'
    : 'Browser storage is unavailable. Your plan still works for this visit.';
  error.hidden = false;
});
 feature/study-pattern-prediction

 feat/estimated-vs-actual-time



S.earnedBadges = normalizeEarnedBadges(S.earnedBadges);
S.workload = normalizeWorkloadState(S.workload);
S.demoMode = S.demoMode === true;
let taskFilters = {
  search: '',
  subject: 'all',
  status: 'all',
  priorities: ['low', 'medium', 'high'],
  sortDuration: 'default',
  sortPriority: 'default'
};

const tidyState = () => {
  S.earnedBadges = normalizeEarnedBadges(S.earnedBadges);
  S.workload = normalizeWorkloadState(S.workload);
  S.demoMode = S.demoMode === true;
};
tidyState();
// A redraw would throw away an open editor or a half-typed field.
const hasDraft = () => Boolean($('#main .task-editor')) || [...document.querySelectorAll(
  '#main input:is([type=text],[type=date],[type=number]):not([data-subject-hex]):not([data-br]), #main textarea')]
  .some(field => field.value !== field.defaultValue);
const redraw = () => {
  if (location.hash.split('?')[0] !== '#/focus' && !hasDraft()) draw(true);
};
const cloud = initCloudSync({
  defaults: DEF,
  getState: () => S,
  isBusy: hasDraft,
  applyState: doc => {
    if (!saveState(storage, { ...S, ...doc }, KEY)) return false;
    Object.assign(S, doc);
    tidyState();
    redraw();
    return true;
  },
  // Another tab saved. Keep this tab's own screen state (the "_" fields).
  reload: () => {
    const ui = Object.fromEntries(Object.entries(S).filter(([name]) => name.startsWith('_')));
    Object.assign(S, loadState(storage, DEF, KEY), ui);
    tidyState();
    redraw();
  },
});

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
  if (day && !S.demoMode) S.workload = recordDailyWorkload(S.workload, S.tasks, day);
  persist();
}
function persist() {
  saveState(storage, S, KEY, (reason) => {
    const error = $('#err');
    error.textContent = reason === 'quota'
      ? 'Your browser storage is full. Free up some space to save your progress.'
      : 'Browser storage is unavailable. Your plan still works for this visit.';
    error.hidden = false;
  });

  cloud.changed();
}

const SEED=[['Biology','Summarise Chapter 4','Read just the first page of Chapter 4'],['Maths','Practise 5 integration problems','Solve one worked example'],['History','Outline your essay introduction','Write one opening sentence'],['Physics','Review lab notes','Skim your lab notes once'],['English','Annotate the assigned poem','Underline three lines that stand out'],['Chemistry','Make 20 flashcards','Make 5 flashcards'],['CS','Debug assignment 3','Re-read the error message and note one clue']].map(x=>({s:x[0],t:x[1],tiny:x[2],done:false}));
const HIST=[['Mon','Okay',4],['Tue','Great',7],['Wed','Low',2],['Thu','Okay',4],['Fri','Great',6],['Sat','Low',1],['Sun','Okay',3]].map(x=>({d:x[0],e:x[1],n:x[2]}));
const FULL={Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday',Sun:'Sunday'};
const EN={low:{n:2,m:10,t:'Low',ic:'🌙',d:'Running on empty. Show me the tiniest next step.',msg:'Two tiny steps is a full day. Resting counts too.'},okay:{n:4,m:25,t:'Okay',ic:'🌤️',d:'Steady enough. A focused block or two works.',msg:'A steady pace wins. One focus block at a time.'},great:{n:99,m:25,t:'Great',ic:'☀️',d:'Feeling sharp. Bring on the full plan.',msg:'You’re on a roll. Go for the stretch goal if you like.'}};
const rm=()=>S.set.rm||matchMedia('(prefers-reduced-motion: reduce)').matches;
function apply(){const s=S.set,d=document.documentElement;d.style.fontSize=s.size+'px';s.hc?d.setAttribute('data-hc','1'):d.removeAttribute('data-hc');s.theme==='auto'?d.removeAttribute('data-theme'):d.setAttribute('data-theme',s.theme);document.body.classList.toggle('dys',!!s.dys);document.body.classList.toggle('rm',!!s.rm);document.body.classList.toggle('calm',!!s.calm)}
// Focus the first match that can take it, so a redraw never drops focus to <body>.
function focusFirst(...selectors) {
  for (const selector of selectors) {
    const el = $(selector);
    if (el && !el.disabled) return el.focus();
  }
}
const dialogOpeners = new WeakMap();
const dialogFocusable = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function focusableInDialog(dialog) {
  return [...dialog.querySelectorAll(dialogFocusable)]
    .filter(el => !el.hidden && !el.closest('[hidden]'));
}
function openDialog(dialog, onConfirm) {
  const opener = document.activeElement;
  dialogOpeners.set(dialog, opener);
  dialog.returnValue = '';
  dialog.addEventListener('close', () => {
    const target = dialogOpeners.get(dialog);
    dialogOpeners.delete(dialog);
    if (dialog.returnValue === 'confirm' && onConfirm) {
      onConfirm();
      if (document.activeElement === document.body) $('#main').focus({ preventScroll: true });
      return;
    }
    if (target?.isConnected) target.focus();
    else if (document.activeElement === document.body) $('#main').focus({ preventScroll: true });
  }, { once: true });
  if (!dialog.open) dialog.showModal();
  if (!dialog.contains(document.activeElement)) {
    (dialog.querySelector('[autofocus]') || focusableInDialog(dialog)[0])?.focus();
  }
}
// Show (or clear, with no message) an error tied to its field by aria-describedby.
function fieldError(field, message = '') {
  $('#' + field.id + '-error').textContent = message;
  if (!message) return field.removeAttribute('aria-invalid');
  field.setAttribute('aria-invalid', 'true');
  field.focus();
}
const say=t=>{$('#live').textContent='';setTimeout(()=>$('#live').textContent=t,50)};
const freshlyAwardedBadgeIds = new Set();
function activeWeeklyPlanKeys(now = new Date()) {
  return S.weekly?.week === currentWeekStart(now) && Array.isArray(S.weekly.plannedKeys)
    ? S.weekly.plannedKeys
    : [];
}
function awardBadges() {
  const awarded = newlyEarnedBadges(S.completionHistory, S.earnedBadges, S.demoMode, activeWeeklyPlanKeys());
  if (!awarded.length) return [];
  S.earnedBadges = [...S.earnedBadges, ...awarded];
  for (const id of awarded) freshlyAwardedBadgeIds.add(id);
  return awarded.map(id => achievementProgress([], [id]).find(badge => badge.id === id).name);
}
function announceBadges(names) {
  if (names.length) say(`Badge earned: ${names.join(', ')}.`);
}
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
  } else if (!S.demoMode) {
    const nextWorkload = recordDailyWorkload(S.workload, S.tasks, day);
    if (JSON.stringify(nextWorkload) !== JSON.stringify(S.workload)) {
      S.workload = nextWorkload;
      persist();
    }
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
  if (['#/today', '#/week', '#/calendar'].includes(location.hash.split('?')[0])) draw(true);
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

function studyPatternsSection() {
  const patterns = analyzeStudyPatterns({
    completionHistory: S.completionHistory,
    energyCheckins: S.energyCheckins,
    focusHistory: S.focusHistory,
    demoMode: S.demoMode,
  });

  const heading = `
    <h2 id="study-patterns-title">
      Personalized study patterns
    </h2>
    <p class="mut">
      Based on your last ${patterns.historyDays} days
      of recorded activity.
    </p>
  `;

  if (patterns.demoMode) {
    return `
      <section class="card study-patterns"
        aria-labelledby="study-patterns-title">
        ${heading}
        <p class="mut">
          Personalized predictions are unavailable in demo mode.
          Build your own study history to discover your patterns.
        </p>
      </section>
    `;
  }

  function renderBars(groups) {
    const max = Math.max(1, ...groups.map(row => row.count));

    return `
      <ul class="sp-chart">
        ${groups.map(row => `
          <li class="sp-chart-row">
            <div class="sp-chart-label">
              <span>${esc(row.label)}</span>
              <strong>${row.count}</strong>
            </div>
            <div class="sp-track" aria-hidden="true">
              <div class="sp-fill"
                style="width:${row.count / max * 100}%">
              </div>
            </div>
          </li>
        `).join('')}
      </ul>
    `;
  }

  return `
    <section class="card study-patterns"
      aria-labelledby="study-patterns-title">

      ${heading}

      <div class="sp-summary">
        <div class="sp-stat">
          <strong>${patterns.totalCompletions}</strong>
          <span>Recorded completions</span>
        </div>
        <div class="sp-stat">
          <strong>${patterns.activeDays}</strong>
          <span>Active study days</span>
        </div>
      </div>

      ${!patterns.sufficientHistory ? `
        <p class="sp-notice">
          Keep recording your study activity.
          At least 10 completions across 5 different days
          are needed for task-based predictions.
        </p>
      ` : ''}

      <div class="sp-grid">
        <div class="sp-panel">
          <h3>Task completion times</h3>
          ${renderBars(patterns.periods)}
          <p class="mut">
            ${patterns.timedCompletions} completions
            with recorded times.
          </p>
        </div>

        <div class="sp-panel">
          <h3>Weekly study activity</h3>
          ${renderBars(patterns.weekdays)}
        </div>
      </div>

      <h3>Energy and study activity</h3>

      <div class="sp-energy-grid">
        ${patterns.energy.map(row => `
          <div class="sp-energy">
            <strong>
              ${esc(row.level[0].toUpperCase() + row.level.slice(1))}
            </strong>

            <span class="sp-energy-value">
              ${row.average === null
                ? '—'
                : row.average.toFixed(1)}
            </span>

            <span class="mut">
              ${row.average === null
                ? 'Not enough data'
                : 'Recorded tasks/day'}
            </span>

            <small>
              ${row.days} check-in ${row.days === 1 ? 'day' : 'days'}
            </small>
          </div>
        `).join('')}
      </div>

      <p class="mut">
        Energy averages require at least three past
        check-in days per energy level.
      </p>

      <h3>Focus session patterns</h3>

      <div class="sp-summary">
        <div class="sp-stat">
          <strong>${patterns.focus.sessions}</strong>
          <span>Completed sessions</span>
        </div>
        <div class="sp-stat">
          <strong>${patterns.focus.minutes}</strong>
          <span>Total focus minutes</span>
        </div>
        <div class="sp-stat">
          <strong>
            ${patterns.focus.averageMinutes ?? '—'}
          </strong>
          <span>Average session minutes</span>
        </div>
      </div>

      <h3>Personalized suggestions</h3>

      ${patterns.predictions.length ? `
        <ul class="sp-predictions">
          ${patterns.predictions.map(item => `
            <li>
              <strong>${esc(item.title)}</strong>
              <p>${esc(item.message)}</p>
              <small class="mut">
                ${esc(item.evidence)}
              </small>
            </li>
          `).join('')}
        </ul>
      ` : `
        <p class="mut">
          More consistent study history will help
          Sprout discover useful patterns.
        </p>
      `}

      <p class="sp-disclaimer mut">
        Suggestions reflect recorded activity, not
        guaranteed productivity. Task completion times
        do not necessarily represent study start times.
        Missing completions do not prove that no studying
        occurred.
      </p>
    </section>
  `;
}

/* ---- Views ---- */
const frequencies = { daily: 'Daily', weekly: 'Weekly', weekdays: 'Weekdays', custom: 'Custom days' };
const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
function displayDate(key) {
  const date = new Date(key + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : 'Unknown date';
}

function achievementIllustration(id) {
  const illustrations = {
    '7-day-study-streak': `<svg viewBox="0 0 120 120" focusable="false">
      <circle class="art-aura" cx="60" cy="60" r="54"/>
      <circle class="art-medal-outline" cx="60" cy="60" r="45"/>
      <g class="art-streak-leaves">
        <path d="M60 10c10 6 12 16 0 25-12-9-10-19 0-25Z"/>
        <path d="M60 10c10 6 12 16 0 25-12-9-10-19 0-25Z" transform="rotate(51.4 60 60)"/>
        <path d="M60 10c10 6 12 16 0 25-12-9-10-19 0-25Z" transform="rotate(102.8 60 60)"/>
        <path d="M60 10c10 6 12 16 0 25-12-9-10-19 0-25Z" transform="rotate(154.2 60 60)"/>
        <path d="M60 10c10 6 12 16 0 25-12-9-10-19 0-25Z" transform="rotate(205.6 60 60)"/>
        <path d="M60 10c10 6 12 16 0 25-12-9-10-19 0-25Z" transform="rotate(257 60 60)"/>
        <path d="M60 10c10 6 12 16 0 25-12-9-10-19 0-25Z" transform="rotate(308.4 60 60)"/>
      </g>
      <circle class="art-medal-center" cx="60" cy="60" r="24"/>
      <text class="art-number" x="60" y="68" text-anchor="middle">7</text>
      <path class="art-medal-ribbon" d="m43 94-4 18 21-10 21 10-4-18"/>
    </svg>`,
    'weekly-goal-achieved': `<svg viewBox="0 0 120 120" focusable="false">
      <circle class="art-aura" cx="60" cy="60" r="52"/>
      <path class="art-trophy" d="M37 24h46v25c0 18-10 29-23 29S37 67 37 49Z"/>
      <path class="art-trophy-handle" d="M37 33H25v12c0 13 8 20 19 20m39-32h12v12c0 13-8 20-19 20"/>
      <path class="art-trophy-stem" d="M52 77v14h16V77"/>
      <path class="art-trophy-base" d="M39 92h42v9H39Zm-6 10h54v8H33Z"/>
      <circle class="art-check-disc" cx="74" cy="65" r="19"/>
      <path class="art-check" d="m64 65 7 7 14-16"/>
      <path class="art-spark" d="m28 73 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
    </svg>`,
    '50-tasks-completed': `<svg viewBox="0 0 120 120" focusable="false">
      <circle class="art-aura" cx="60" cy="55" r="54"/>
      <path class="art-premium-ribbon" d="m38 78-5 34 27-13 27 13-5-34Z"/>
      <path class="art-premium-medal" d="m60 5 11 12 17-5 4 17 17 4-5 17 12 11-12 11 5 17-17 4-4 17-17-5-11 12-11-12-17 5-4-17-17-4 5-17L4 61l12-11-5-17 17-4 4-17 17 5Z"/>
      <circle class="art-premium-ring" cx="60" cy="61" r="37"/>
      <circle class="art-premium-center" cx="60" cy="61" r="29"/>
      <text class="art-number art-number-premium" x="60" y="69" text-anchor="middle">50</text>
      <path class="art-spark" d="m20 52 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
    </svg>`,
    'consistent-learner': `<svg viewBox="0 0 120 120" focusable="false">
      <circle class="art-aura" cx="60" cy="60" r="53"/>
      <path class="art-wreath-stem" d="M35 94C17 78 18 49 35 31m50 63c18-16 17-45 0-63"/>
      <path class="art-wreath-leaf" d="M29 77c-13-2-16-12-13-21 11 1 17 8 13 21Zm2-21c-11-6-10-16-4-23 10 5 13 13 4 23Zm9-18c-6-11 0-19 9-22 6 10 4 18-9 22Zm42 39c13-2 16-12 13-21-11 1-17 8-13 21Zm-2-21c11-6 10-16 4-23-10 5-13 13-4 23Zm-9-18c6-11 0-19-9-22-6 10-4 18 9 22Z"/>
      <rect class="art-calendar" x="40" y="44" width="40" height="43" rx="8"/>
      <path class="art-calendar-top" d="M40 55h40"/>
      <path class="art-calendar-ring" d="M50 39v11m20-11v11"/>
      <path class="art-check" d="m50 70 7 7 14-15"/>
      <circle class="art-spark" cx="92" cy="31" r="4"/>
    </svg>`,
  };
  return illustrations[id] || '';
}

const WORKLOAD_SEVERITY = {
  info: 'Note',
  gentle: 'Gentle check',
  attention: 'Heads up',
};
const CONSISTENCY_LABEL = {
  'insufficient-history': 'Gathering history',
  steady: 'Steady pace',
  dropped: 'Lighter recent pace',
  improving: 'Building momentum',
};
function workloadSection({ compact = false } = {}) {
  const report = analyzeWorkload({
    tasks: S.tasks,
    completionHistory: S.completionHistory,
    occurrenceHistory: S.occurrenceHistory,
    hist: S.hist,
    focusHistory: S.focusHistory,
    weekly: S.weekly,
    energy: S.energy,
    workload: S.workload,
    today: day,
    demoMode: S.demoMode,
  });
  if (compact && !report.suggestions.length) return '';

  const { summary, historical, consistency } = report;
  const metrics = compact ? '' : `<dl class="wl-metrics">
    <div><dt>Due today</dt><dd>${summary.completedCount} / ${summary.plannedCount} done</dd></div>
    <div><dt>Pending time</dt><dd>${summary.pendingMinutes} min</dd></div>
    <div><dt>Pace trend</dt><dd>${CONSISTENCY_LABEL[consistency.status] || 'Gathering history'}</dd></div>
    <div><dt>Daily average</dt><dd>${historical.avgCompletedPerDay !== null ? `${historical.avgCompletedPerDay.toFixed(1)} tasks` : 'Not enough history yet'}</dd></div>
  </dl>`;

  const items = report.suggestions.map(item => {
    const taskList = item.items.length
      ? `<ul class="wl-task-list">${item.items.map(t => `<li><b>${esc(t.title)}</b> <span class="mut">· ${esc(t.subject)} · ${t.minutes} min</span></li>`).join('')}</ul>`
      : '';
    return `<li class="wl-item wl-${item.severity}">
      <div class="wl-item-head">
        <span class="wl-badge">${WORKLOAD_SEVERITY[item.severity] || 'Note'}</span>
        <button type="button" class="lnk wl-dismiss" data-a="wl-dismiss" data-v="${esc(item.id)}" aria-label="Dismiss suggestion: ${esc(item.title)}">Dismiss</button>
      </div>
      <h3>${esc(item.title)}</h3>
      <p>${esc(item.message)}</p>
      <p class="mut wl-tip">${esc(item.suggestion)}</p>
      ${taskList}
      ${item.action ? `<a class="lnk wl-action" href="${item.action.href}">${esc(item.action.label)} →</a>` : ''}
    </li>`;
  }).join('');

  const body = report.suggestions.length
    ? `<ul class="wl-list">${items}</ul>`
    : `<p class="mut" style="margin:0">${report.dismissedCount > 0 ? 'All current workload suggestions are dismissed.' : 'Your current workload looks balanced. Small, steady steps add up.'}</p>`;

  const restoreBtn = !compact && report.dismissedKeys.length
    ? `<div class="row wl-footer"><button type="button" class="b o" data-a="wl-restore">Show dismissed suggestions (${report.dismissedKeys.length})</button></div>`
    : '';

  return `<section class="card${compact ? ' ne wl-compact' : ' wl-card'}" aria-labelledby="${compact ? 'wl-today-title' : 'workload-title'}"${compact ? '' : ' style="margin-top:24px"'}>
    <h2 id="${compact ? 'wl-today-title' : 'workload-title'}" tabindex="-1" style="font-size:1.25rem">Workload &amp; pacing</h2>
    <p class="mut wl-note">Based on your recorded tasks and history — a planning aid, not a medical or psychological assessment.</p>
    ${metrics}
    ${body}
    ${restoreBtn}
  </section>`;
}

function timeUsageSection() {
  const usage = summarizeTimeUsage(S.tasks);
  if (!usage.count) {
    return `<section class="card" style="margin-top:24px" aria-labelledby="time-usage-title">
      <h2 id="time-usage-title" style="font-size:1.25rem">Estimated vs actual time</h2>
      <p class="mut">Add actual minutes to tasks to compare your estimates with the time you spent.</p>
    </section>`;
  }
  return `<section class="card" style="margin-top:24px" aria-labelledby="time-usage-title">
    <h2 id="time-usage-title" style="font-size:1.25rem">Estimated vs actual time</h2>
    <p class="mut">Based on ${usage.count} task${usage.count === 1 ? '' : 's'} with recorded actual time.</p>
    <dl class="wl-metrics">
      <div><dt>Estimated total</dt><dd>${usage.totalEstimated} min</dd></div>
      <div><dt>Actual total</dt><dd>${usage.totalActual} min</dd></div>
      <div><dt>Difference</dt><dd>${formatDifference(usage.difference)}</dd></div>
      <div><dt>Average per task</dt><dd>${usage.averageDifference >= 0 ? '+' : ''}${usage.averageDifference} min</dd></div>
    </dl>
  </section>`;
}

function achievementSection() {
  const now = new Date();
  const plannedKeys = activeWeeklyPlanKeys(now);
  const weeklyPlan = weeklyPlanProgress(S.completionHistory, plannedKeys, now);
  const hasCurrentPlan = S.weekly?.week === currentWeekStart(now);
  const badges = achievementProgress(S.completionHistory, S.earnedBadges, now, plannedKeys);
  return `<section class="card achievements" aria-labelledby="achievement-title">
    <h2 id="achievement-title">Your badges</h2>
    <p class="mut achievement-intro">Every little win helps your study garden grow.</p>
    ${S.demoMode ? '<p class="mut">Badges do not unlock while using demo data.</p>' : ''}
    ${weeklyPlan.target
      ? `<p class="mut" role="status">This week’s plan: ${weeklyPlan.progress} of ${weeklyPlan.target} scheduled tasks completed.</p>`
      : `<p class="mut" role="status">${hasCurrentPlan ? 'No tasks are scheduled in this week’s plan yet.' : 'Generate a plan in Weekly plan to track this badge.'}</p>`}
    <ul class="achievement-list">${badges.map(badge => {
      const justUnlocked = freshlyAwardedBadgeIds.delete(badge.id);
      return `<li class="achievement${badge.earned ? ' achievement-earned' : ' achievement-locked'}${justUnlocked ? ' achievement-unlock' : ''}">
      ${justUnlocked ? `<span class="achievement-leaf-burst" aria-hidden="true">${'<i></i>'.repeat(7)}</span>` : ''}
      <span class="achievement-art achievement-art-${badge.id}" aria-hidden="true">${achievementIllustration(badge.id)}</span>
      <div class="achievement-copy">
        <div class="achievement-meta"><span class="achievement-status">${badge.earned ? 'Earned' : 'Locked'}</span></div>
        <h3>${esc(badge.name)}</h3>
        <p>${esc(badge.requirement)}</p>
        ${badge.target
          ? `<progress value="${badge.earned ? badge.target : Math.min(badge.progress, badge.target)}" max="${badge.target}" aria-label="${esc(badge.name)} progress"></progress>
            <p class="mut">Progress: ${badge.earned ? badge.target : Math.min(badge.progress, badge.target)} of ${badge.target}${badge.streak ? ' consecutive days' : badge.target === 1 ? ' task' : ' tasks'}.</p>`
          : '<p class="mut">Generate a Weekly plan with tasks to track progress.</p>'}
      </div>
    </li>`;
    }).join('')}</ul>
  </section>`;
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

function actualTimeField(task = {}) {
  return `<label class="f">Actual minutes spent (optional)
    <input name="actualM" type="text" inputmode="numeric"
      value="${task.actualM ?? ''}" placeholder="e.g. 30"
      style="width: 140px; flex-shrink: 0;">
  </label>`;
}

function noteSummary(task) {
  return task.notes ? `<span class="schedule">📝 ${esc(task.notes)}</span>` : '';
}

function planSummary(t) {
  const cmp = compareTaskTime(t);
  const timeText = cmp
    ? `${cmp.estimated} min (est) · ${cmp.actual} min (actual) · ${formatDifference(cmp.difference)}`
    : `${esc(t.m || 25)} min`;
  return `${subjectDot(t.s)}<b>${esc(t.t)}</b>${t.done ? ' ✓ done' : ''}<br><span class="mut" style="font-size:.875rem">${esc(t.s)} · ${timeText} · First step: ${esc(t.tiny)}</span>${prioritySummary(t)}${scheduleSummary(t)}${noteSummary(t)}`;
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
    const cmp = compareTaskTime(t);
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
      <div class="row"><span class="tag">${cmp ? `${cmp.estimated} est / ${cmp.actual} actual` : `${low ? 10 : item.minutes} min`}</span>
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
  dateKey: localDateKey(now),
  energy: S.energyDate === day ? S.energy : undefined,
  status,
  demoMode: S.demoMode,
  });
  if (!result.entry) {
    if (result.timer !== T && result.timer?.recorded) {
      T = result.timer;
      persistActiveTimer();
    }
    return null;
  }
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
    ${hasFilter ? '<button type="button" id="clear-task-filters-btn" class="lnk" data-a="fh-reset-filters">Clear filters</button>' : ''}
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

function studyPicker() {
  const open = S.tasks.filter(t => !t.done);
  const linked = open.some(t => t.id === T.taskId);
  const current = !linked && T.subject ? `<option value="keep" selected>${esc(T.subject)}</option>` : '';
  return `<label class="study-pick">Studying
    <select id="study-task"><option value="">No subject</option>${current}${open.map(t =>
      `<option value="${esc(t.id)}" ${t.id === T.taskId ? 'selected' : ''}>${esc(t.t)} (${esc(t.s || 'General')})</option>`).join('')}</select></label>`;
}

function subjectCard() {
  const history = Array.isArray(S.focusHistory) ? S.focusHistory : [];
  const stats = weeklySubjectStats(history, [...S.subs, ...S.tasks.map(t => t.s || 'General')], day);
  const max = Math.max(stats.unassigned, ...stats.rows.map(r => r.seconds), 1);
  const bar = (name, seconds) => `<li><span>${esc(name)}</span><span class="mut">${formatStudyTime(seconds)}</span>
    <span class="subj-bar" aria-hidden="true"><span style="width:${seconds / max * 100}%;background:${esc(S.subjectColors?.[subjectKey(name)] || 'var(--btn)')}"></span></span></li>`;
  const summary = stats.total
    ? `<p>${formatStudyTime(stats.total)} studied on ${stats.daysStudied} of the last 7 days.</p>
      ${stats.most.length ? `<p>Most studied: <b>${esc(stats.most.join(', '))}</b>${stats.least.length ? `. Least studied: <b>${esc(stats.least.join(', '))}</b>` : ''}</p>` : ''}`
    : '<p class="mut">No study time in the last 7 days. Pick a task on the Focus screen to start tracking.</p>';
  return `<div class="card" style="margin-top:24px" id="insights-subjects">
    <h2 style="font-size:1.25rem">Last 7 days by subject</h2>${summary}
    <ul class="subj-list">${stats.rows.map(r => bar(r.name, r.seconds)).join('')}${stats.unassigned ? bar('Unassigned', stats.unassigned) : ''}</ul>
  </div>`;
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
    <div class="pomo-grid">
      <label for="br-after">Remind me to take a break after (min of focus)<input id="br-after" type="number" min="1" max="${MAX_REMIND_MINUTES}" step="1" data-br value="${normalizeReminder(S.breakReminder).after}"></label>
    </div>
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
        <button class="b o" type="button" data-a="pomo-reset" id="pomo-reset">Reset defaults</button>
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

let aiState = {
  open: false,
  goals: '',
  availableHours: '2',
  energy: '',
  subjects: null,
  draft: null,
  loading: false,
  error: '',
};

function ensureAiSubjects() {
  if (!Array.isArray(aiState.subjects) || !aiState.subjects.length) {
    aiState.subjects = S.subs.length
      ? S.subs.map(name => ({ name, priority: 'medium', deadline: '' }))
      : [{ name: '', priority: 'medium', deadline: '' }];
  }
  return aiState.subjects;
}

function aiDraftTotal(draft = aiState.draft) {
  if (!draft || !Array.isArray(draft.items)) return 0;
  return draft.items.reduce((sum, item) => sum + (item.included !== false ? (parseInt(item.m, 10) || 0) : 0), 0);
}

function updateAiDraftItem(input) {
  const item = aiState.draft?.items?.[Number(input.dataset.i)];
  if (!item) return;

  const field = input.dataset.aiEdit;

  if (field === 'included') {
    item.included = input.checked;
  } else if (field === 'm') {
    item.m = Math.min(180, Math.max(5, parseInt(input.value, 10) || 25));
  } else {
    item[field] = input.value;
  }

  const budget = $('#ai-budget');

  if (budget && aiState.draft) {
    const total = aiDraftTotal(aiState.draft);
    const over = total > aiState.draft.availableMinutes;
    const count = aiState.draft.items.filter(x => x.included !== false).length;

    budget.className = over ? 'ai-warn' : 'mut';
    budget.textContent = `Selected: ${total} min of ${aiState.draft.availableMinutes} min available (${count} ${count === 1 ? 'task' : 'tasks'})${over ? ' · Over your time limit — adjust minutes or uncheck an item.' : ''}`;

    const saveBtn = $('#ai-save-btn');
    if (saveBtn) saveBtn.disabled = count === 0;
  }
}

function aiDraftMarkup() {
  const draft = aiState.draft;
  if (!draft) return '';
  const total = aiDraftTotal(draft);
  const overBudget = total > draft.availableMinutes;
  const includedCount = draft.items.filter(item => item.included !== false).length;
  const badge = draft.source === 'ai'
    ? '<span class="ai-badge ai-src-ai">AI generated</span>'
    : '<span class="ai-badge ai-src-fallback">Local smart fallback</span>';
  const rows = draft.items.map((item, i) => `<li class="ai-item">
    <div class="ai-item-head">
      <label class="ai-check"><input type="checkbox" data-ai-edit="included" data-i="${i}" ${item.included !== false ? 'checked' : ''} aria-label="Include ${esc(item.t)}"><span>Include</span></label>
      <button type="button" class="lnk ai-rm" data-a="ai-remove-item" data-v="${i}" aria-label="Remove ${esc(item.t)}">Remove</button>
    </div>
    <div class="ai-item-grid">
      <label>Task<input type="text" data-ai-edit="t" data-i="${i}" value="${esc(item.t)}"></label>
      <label>Subject<input type="text" data-ai-edit="s" data-i="${i}" value="${esc(item.s)}"></label>
      <label>Minutes (5–180)<input type="number" min="5" max="180" step="1" data-ai-edit="m" data-i="${i}" value="${esc(item.m)}"></label>
      <label>Priority<select data-ai-edit="priority" data-i="${i}">
        ${['high', 'medium', 'low'].map(p => `<option value="${p}" ${item.priority === p ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}
      </select></label>
      <label>Deadline<input type="date" data-ai-edit="deadline" data-i="${i}" value="${esc(item.deadline || '')}"></label>
      <label class="ai-span-full">Tiny first step<input type="text" data-ai-edit="tiny" data-i="${i}" value="${esc(item.tiny)}"></label>
    </div>
  </li>`).join('');
  return `<div class="ai-draft" id="ai-draft" role="region" aria-label="Generated study plan preview">
    <div class="row ai-draft-head">${badge}<span class="mut">${esc(draft.notice)}</span></div>
    <p class="ai-summary">${esc(draft.summary)}</p>
    <p class="${overBudget ? 'ai-warn' : 'mut'}" id="ai-budget" role="status" aria-live="polite">
      Selected: ${total} min of ${draft.availableMinutes} min available (${includedCount} ${includedCount === 1 ? 'task' : 'tasks'})${overBudget ? ' · Over your time limit — adjust minutes or uncheck an item.' : ''}
    </p>
    ${draft.items.length ? `<ol class="ai-items">${rows}</ol>` : '<p class="mut">No tasks remaining in draft. Regenerate or discard.</p>'}
    <div class="row ai-draft-actions">
      <button type="button" class="b" id="ai-save-btn" data-a="ai-save" ${includedCount ? '' : 'disabled'}>Save plan to my tasks</button>
      <button type="button" class="b o" data-a="ai-regenerate">Regenerate</button>
      <button type="button" class="b o" data-a="ai-discard">Discard draft</button>
    </div>
  </div>`;
}

function aiPlannerInner() {
  const subjects = ensureAiSubjects();
  const currentEnergyLabel = S.energy && EN[S.energy] ? ` (${EN[S.energy].t})` : ' (Okay)';
  const subjectRows = subjects.map((sub, i) => `<div class="ai-sub-row" data-ai-sub-row="${i}">
    <label for="ai-sub-name-${i}">Subject<input id="ai-sub-name-${i}" type="text" data-ai-sub="name" data-i="${i}" value="${esc(sub.name)}" placeholder="e.g. Maths"></label>
    <label for="ai-sub-pri-${i}">Priority<select id="ai-sub-pri-${i}" data-ai-sub="priority" data-i="${i}">
      ${['high', 'medium', 'low'].map(p => `<option value="${p}" ${sub.priority === p ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}
    </select></label>
    <label for="ai-sub-dl-${i}">Deadline (optional)<input id="ai-sub-dl-${i}" type="date" data-ai-sub="deadline" data-i="${i}" value="${esc(sub.deadline || '')}"></label>
    ${subjects.length > 1 ? `<button type="button" class="lnk ai-rm" data-a="ai-remove-sub" data-v="${i}" aria-label="Remove subject row ${i + 1}">Remove</button>` : ''}
  </div>`).join('');
  return `<summary>AI-assisted study plan (optional)</summary>
    <p class="mut ai-intro">Share your goals, available time, and subject priorities. Uses an optional server-side AI proxy if configured, or Sprout’s local energy-aware planner automatically — no API keys are stored in the browser.</p>
    <form data-a="ai-generate" class="ai-form" novalidate>
      <label class="f" for="ai-goals">Study goals</label>
      <textarea id="ai-goals" name="goals" rows="2" maxlength="${MAX_GOALS_LENGTH}" placeholder="e.g. Revise Chapter 4 and finish practice problems" aria-describedby="ai-error">${esc(aiState.goals)}</textarea>
      <div class="ai-req-grid">
        <label for="ai-hours">Available hours (${MIN_AVAILABLE_HOURS}–${MAX_AVAILABLE_HOURS})<input id="ai-hours" name="availableHours" type="number" min="${MIN_AVAILABLE_HOURS}" max="${MAX_AVAILABLE_HOURS}" step="0.5" value="${esc(aiState.availableHours)}" aria-describedby="ai-error"></label>
        <label for="ai-energy">Energy preference<select id="ai-energy" name="energy">
          <option value="" ${aiState.energy === '' ? 'selected' : ''}>Use current energy${currentEnergyLabel}</option>
          <option value="low" ${aiState.energy === 'low' ? 'selected' : ''}>Low (gentle tiny steps)</option>
          <option value="okay" ${aiState.energy === 'okay' ? 'selected' : ''}>Okay (steady 25-min blocks)</option>
          <option value="great" ${aiState.energy === 'great' ? 'selected' : ''}>Great (full focus blocks)</option>
        </select></label>
      </div>
      <fieldset class="ai-subjects">
        <legend>Subjects, priorities & deadlines</legend>
        ${subjectRows}
        <button type="button" class="b o ai-add-sub" data-a="ai-add-sub">+ Add subject</button>
      </fieldset>
      <div id="ai-error" role="alert" class="ai-err">${esc(aiState.error)}</div>
      <div class="row">
        <button class="b" type="submit" id="ai-gen-btn" ${aiState.loading ? 'disabled' : ''}>${aiState.loading ? 'Generating plan…' : 'Generate study plan'}</button>
      </div>
    </form>
    ${aiDraftMarkup()}`;
}

function refreshAiPlanner() {
  const el = $('#ai-planner');
  if (el) {
    el.open = aiState.open;
    el.innerHTML = aiPlannerInner();
  }
}

async function runAiGeneration() {
  reconcileDay();
  const subjects = ensureAiSubjects();
  const energy = aiState.energy || S.energy || 'okay';
  const validation = validateRequirements({
    goals: aiState.goals,
    availableHours: aiState.availableHours,
    energy,
    subjects,
  }, day);

  if (validation.error) {
    aiState.error = validation.error;
    aiState.open = true;
    refreshAiPlanner();
    const targetId = validation.field === 'goals'
      ? 'ai-goals'
      : validation.field === 'availableHours'
        ? 'ai-hours'
        : validation.field === 'deadline'
          ? 'ai-sub-dl-0'
          : 'ai-sub-name-0';
    const target = document.getElementById(targetId);
    target?.setAttribute('aria-invalid', 'true');
    target?.focus();
    return;
  }

  aiState.error = '';
  aiState.loading = true;
  aiState.open = true;
  refreshAiPlanner();
  say('Generating study plan');

  const plan = await generateStudyPlan(validation.value);
  aiState.loading = false;
  aiState.draft = plan;
  refreshAiPlanner();
  say(`${plan.source === 'ai' ? 'AI' : 'Fallback'} study plan ready with ${plan.items.length} tasks`);
  $('#ai-save-btn')?.focus();
}

function confirmDuplicateTasks(candidates, action, proceed, ignoreId = null) {
  const duplicates = findDuplicateTasks(S.tasks, candidates, ignoreId);
  if (!duplicates.length) return proceed();
  const dialog = $('#dup-dialog');
  const unique = [...new Map(duplicates.map(task => [taskKey(task), task])).values()];
  $('#dup-title').textContent = unique.length === 1 ? 'Possible duplicate task' : 'Possible duplicate tasks';
  $('#dup-desc').innerHTML = `<p>${unique.length === 1
    ? 'A task with the same title and subject already exists:'
    : 'These tasks match existing tasks by title and subject:'}</p>
    <ul>${unique.map(task => `<li><b>${esc(task.t)}</b> <span class="mut">${esc(task.s || 'General')}</span></li>`).join('')}</ul>
    <p class="mut">You can still ${action.toLowerCase()} ${unique.length === 1 ? 'it' : 'them'} if this is intentional.</p>`;
  $('#dup-confirm').textContent = action + ' anyway';
  openDialog(dialog, proceed);
}

function saveTask(form) {
  const data = new FormData(form);
  const editing = form.dataset.a === 'save';
  if (editing) reconcileDay();
  const previous = editing && S.tasks.find(t => t.id == form.dataset.v);
  const title = data.get('t').trim();
  const error = (field, message) => {
    let errorBox = form.querySelector('[role="alert"]');

    if (!errorBox) {
      errorBox = document.createElement('p');
      errorBox.setAttribute('role', 'alert');
      errorBox.className = 'field-err';
      form.appendChild(errorBox);
    }

    errorBox.textContent = message;
    field?.setAttribute('aria-invalid', 'true');
    field?.focus();
  };
  if (!title) return error(form.elements.t, 'Enter a task name.');
  if (editing && !previous) return;
  let task = previous ? { ...previous } : { id: freshId(), done: false, m: 25 };
  task.t = title;
  task.s = data.get('s').trim() || 'General';

      const notes = (data.get('notes') || '').trim();
  if (notes) task.notes = notes;
  else delete task.notes;

  const rawActual = data.get('actualM');
  if (rawActual !== null && String(rawActual).trim() !== '') {
    task.actualM = normalizeActualMinutes(rawActual);
  } else {
   delete task.actualM;
  }

  if (editing) {
    task.m = Math.min(180, Math.max(5, parseInt(data.get('m'), 10) || 25));
    task.tiny = data.get('tiny').trim() || 'Start with just 10 minutes';
  } else {
    if (data.get('m')) {
      task.m = Math.min(180, Math.max(5, parseInt(data.get('m'), 10) || 25));
    }
    task.tiny = 'Start with just 10 minutes: ' + title;
  }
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
  const commit = () => {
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
      S.tasks[S.tasks.indexOf(previous)] = task;
    } else {
      S.tasks.push(task);
    }
    S._ed = null;
    save();
    draw(true);
    say(editing ? 'Task updated' : 'Task added');
    $(editing ? '#ed' + task.id : '#single-title')?.focus();
  };

  if (editing) {
    if (taskKey(previous) === taskKey(task)) return commit();
    confirmDuplicateTasks([task], 'Save', commit, task.id);
  } else {
    confirmDuplicateTasks([task], 'Add', commit);
  }
}

const TIMES=['Morning','Afternoon','Evening'];
const V={
week: () => '<div id="week"></div>',
calendar: () => '<div id="calendar"></div>',
'':()=>`<div class="grid hero"><div><p class="mut" style="font-weight:500">An adaptive study planner</p><h1>Study at the pace your energy allows.</h1><p style="font-size:1.25rem" class="mut">Sprout reshapes your day around how you feel. No guilt-trip task lists, just the right amount for today.</p><div class="row"><button class="b" data-a="demo">Try the demo</button><a class="b o" data-a="fresh" href="#/onboard">Start fresh</a></div></div><div class="pl" aria-hidden="true"><svg class="sway" viewBox="0 0 200 240" style="max-width:320px">${plant(4).replace(/^<svg[^>]*>/,'').replace('</svg>','')}</svg></div></div>
<section style="margin-top:64px" aria-labelledby="h-how"><h2 id="h-how">How it works</h2><div class="grid g3">${[['Check in','Tell Sprout your energy: Low, Okay or Great. It takes five seconds.'],['Get your plan','Low days show two tiny steps. Great days unlock the full list and a stretch goal.'],['Watch it grow','Every finished task grows your plant through five stages. Gentle feedback, no streak shame.']].map((x,i)=>`<div class="card"><div class="num" aria-hidden="true">${i+1}</div><h3>${x[0]}</h3><p class="mut">${x[1]}</p></div>`).join('')}</div></section>
<section style="margin-top:64px" aria-labelledby="h-a11y"><h2 id="h-a11y">Accessibility is the core, not an add-on</h2><div class="grid g3">${[['Dyslexia-friendly mode','Roomier spacing and an easy-to-read typeface.'],['Your text size','Scale text up or down and it stays that way.'],['High contrast + calm mode','Stronger contrast, and a mode that hides everything non-essential.'],['Reduced motion','Respects your system setting and has its own switch.'],['Keyboard and screen reader ready','Skip link, focus rings, live timer announcements.'],['Never colour alone','Every state also has a label, icon or pattern.']].map(x=>`<div class="card" style="padding:20px"><h3>${x[0]}</h3><p class="mut" style="margin:0">${x[1]}</p></div>`).join('')}</div></section>
<div class="card" style="margin-top:64px;text-align:center"><h2>See it in 30 seconds</h2><p class="mut">Demo mode loads sample tasks and a week of history.</p><button class="b c" data-a="demo">Try the demo</button></div>`,
onboard:()=>{const o=S._ob||0;const body=[`<label class="f" for="nm">What should we call you?</label><input id="nm" type="text" value="${esc(S.name)}" autocomplete="given-name" placeholder="e.g. Alex">`,`<p class="f" style="font-weight:500" id="sl">Which subjects are you studying?</p><div class="row" role="group" aria-labelledby="sl">${['Maths','Biology','Physics','Chemistry','History','English','CS','Economics'].map(s=>`<button class="chip" id="sub-${s}" aria-pressed="${S.subs.includes(s)}" data-a="sub" data-v="${s}">${s}</button>`).join('')}</div>`,`<p class="f" style="font-weight:500" id="tl">When do you like to study?</p><div class="row" role="radiogroup" aria-labelledby="tl">${TIMES.map((s,i)=>`<button class="chip" id="time-${s}" role="radio" aria-checked="${S.time===s}" tabindex="${S.time===s||(!i&&!TIMES.includes(S.time))?0:-1}" data-a="time" data-v="${s}">${s}</button>`).join('')}</div>`][o];
return `<div class="card" style="max-width:560px;margin:auto"><p class="mut">Step ${o+1} of 3</p><div class="prog" role="progressbar" aria-label="Setup progress" aria-valuetext="Step ${o+1} of 3" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${o+1}" style="margin-bottom:24px"><i style="width:${(o+1)/3*100}%"></i></div><h1 style="font-size:1.75rem">${['Welcome to Sprout','Your subjects','Your best time'][o]}</h1>${body}<div class="row" style="margin-top:32px;justify-content:space-between"><span class="row">${o?'<button class="b o" data-a="back">Back</button>':''}<button class="b" data-a="next">${o===2?'Finish':'Next'}</button></span><a class="lnk" href="#/checkin" data-a="skip">Skip for now</a></div></div>`},
checkin:()=>`<div style="max-width:900px;margin:auto"><h1>${S.name?esc(S.name)+', how’s':'How’s'} your energy today?</h1><p class="mut" style="font-size:1.25rem">Be honest. Sprout will fit the plan to you, not the other way round.</p><div class="big" role="group" aria-label="Energy level">${Object.entries(EN).map(([k,v])=>`<button class="eb" data-a="energy" data-v="${k}" aria-pressed="${S.energy===k}"><span class="ic" aria-hidden="true">${v.ic}</span><b>${v.t}</b><span class="mut">${v.d}</span>${S.energy===k?'<span class="eb-now" aria-hidden="true">✓ Current</span>':''}</button>`).join('')}</div></div>`,
today:()=>{const e=S.energy,E=EN[e],plan=todayPlan(),a=shown(plan),dn=a.filter(t=>t.done).length,st=plantStage(a);
const suggestions = studyRecommendations(plan.rows.map(row => row.task), S.completionHistory, S.hist, {
  visible: plan.rows.slice(0, a.length), manual: Boolean(plan.order), energy: e, expanded, now: new Date(),
});
const list=a.length?todayList(plan,a.length):`<div class="card" style="text-align:center"><div aria-hidden="true" style="font-size:3rem">🪴</div><h2>Nothing planned yet</h2><p class="mut">Add your first task, or load sample tasks to explore.</p><a class="b" href="#/plan">Add my tasks</a> <button class="b o" data-a="demo">Load demo tasks</button></div>`;
 feature/daily-motivational-quotes
return `<div class="${e==='low'?'low':''}"><div class="row" style="justify-content:space-between"><div><h1>${S.name?'Hi '+esc(S.name)+'. ':''}${E.t==='Low'?'A gentle day':E.t==='Okay'?'A steady day':'A big day'}</h1><p class="mut" style="font-size:1.25rem">${E.msg}</p><p class="mut" aria-label="Daily motivational quote" style="font-size:1.1rem">💬 ${quoteForToday(e)}</p></div><a class="b o" href="#/checkin">Change energy</a></div>
<div class="grid g2" style="margin-top:16px"><div><div class="row" style="margin-bottom:12px;justify-content:space-between"><h2 style="margin:0;font-size:1.25rem">${e==='low'?'Your tiny steps':'Today’s tasks'}</h2><span aria-hidden="true" class="mut">${dn} of ${a.length} done</span></div><div class="prog" role="progressbar" aria-label="Tasks done" aria-valuemin="0" aria-valuemax="${a.length}" aria-valuenow="${dn}" style="margin-bottom:20px"><i style="width:${a.length?dn/a.length*100:0}%"></i></div>${list}

return `<div class="${e==='low'?'low':''}"><div class="row today-head" style="justify-content:space-between"><div><h1>${S.name?'Hi '+esc(S.name)+'. ':''}${E.t==='Low'?'A gentle day':E.t==='Okay'?'A steady day':'A big day'}</h1><p class="mut" style="font-size:1.25rem">${E.msg}</p></div><a class="b o" href="#/checkin">Change energy</a></div>
<div class="grid g2" style="margin-top:16px"><div><div class="row today-progress-head" style="margin-bottom:12px;justify-content:space-between"><h2 style="margin:0;font-size:1.25rem">${e==='low'?'Your tiny steps':'Today’s tasks'}</h2><span aria-hidden="true" class="mut">${dn} of ${a.length} done</span></div><div class="prog" role="progressbar" aria-label="Tasks done" aria-valuemin="0" aria-valuemax="${a.length}" aria-valuenow="${dn}" style="margin-bottom:20px"><i style="width:${a.length?dn/a.length*100:0}%"></i></div>${list}

${a.length&&dn===a.length?'<div class="card" style="margin-top:20px"><h3>Today’s goal complete 🌸</h3><p class="mut" style="margin:0">Your plant is in full bloom. Rest well.</p></div>':''}
<p style="margin-top:16px"><a href="#/plan">Manage, edit or reorder my tasks</a></p>${e!=='low'?`<form data-a="add" class="row quick-add" style="margin-top:20px"><label class="sr" for="nt">Add a task</label><input id="nt" type="text" placeholder="Add a task…" aria-describedby="nt-error"><button class="b o" type="submit">Add</button></form><p id="nt-error" class="field-err" role="alert"></p>`:''}</div>
<aside class="grid" style="align-content:start">${workloadSection({ compact: true })}<section class="card ne" aria-labelledby="study-recommendations"><h2 id="study-recommendations" style="font-size:1.25rem">Your study recommendations</h2><ul>${suggestions.map(message=>`<li>${esc(message)}</li>`).join('')}</ul><p class="mut" style="font-size:.875rem">Based on your recorded activity, not measured focus time.</p></section><div class="card pl"><h2 style="font-size:1.25rem">Your plant</h2><div id="pl">${plant(st,rm()?'':(S._ls!==st?'pop':''))}</div><p style="margin:0"><b>${SN[st]}</b> <span class="mut">· stage ${st+1} of 5</span></p></div>


${a.length?`<div class="card"><h3>${e==='low'&&!S.pomodoro?.customized?'One 10-minute step':'Focus block'}</h3><p class="mut">${e==='low'&&!S.pomodoro?.customized?'Just ten minutes. You can stop whenever.':'A customizable Pomodoro timer with breaks and session history.'}</p><a class="b" href="#/focus">Start ${activeFocusMinutes()}-min focus</a></div>`:''}
${e==='great'?`<div class="card ne"><h3>Stretch goal ✨</h3><p class="mut" style="margin:0">Explain one concept out loud in 5 minutes, no notes.</p></div><div class="card ne"><h3>🔥 ${S.streak||1}-day streak</h3><p class="mut" style="margin:0">Low days count too. Showing up is the point.</p></div>`:''}</aside></div></div>`},
focus:()=>`<div class="fs"><div class="fs-inner">
<h1 class="sr">Focus timer</h1>
<div class="row pomo-modes" role="group" aria-label="Timer mode">
  <button type="button" class="chip" data-a="tmode" data-v="focus" aria-pressed="true">Focus</button>
  <button type="button" class="chip" data-a="tmode" data-v="shortBreak" aria-pressed="false">Short break</button>
  <button type="button" class="chip" data-a="tmode" data-v="longBreak" aria-pressed="false">Long break</button>
</div>
<p id="mode" class="mut" style="font-size:1.25rem;font-weight:500">Focus time</p>
${studyPicker()}
<div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90" fill="none" stroke="var(--sage)" stroke-width="10"/><circle id="rg" cx="100" cy="100" r="90" fill="none" stroke="var(--btn)" stroke-width="10" stroke-linecap="round" stroke-dasharray="565.5" stroke-dashoffset="0"/></svg><div class="in"><div class="tm" id="tm" role="timer" aria-live="off">--:--</div></div></div>
<p id="fstats" class="mut fh-stats"></p>
<p id="fm" class="mut" style="min-height:1.6em;margin-top:12px"></p>
<div id="br" class="card" style="margin-bottom:16px" role="status" hidden></div>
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
<p class="row" style="justify-content:center;margin-top:16px"><button type="button" class="lnk" data-a="ap" aria-haspopup="dialog"><span aria-hidden="true">♿</span> Accessibility</button></p>
</div></div>`,
insights:()=>{const H=S.hist;
const focusCard = (() => {
  const list = Array.isArray(S.focusHistory) ? S.focusHistory : [];
  if (!list.length) return '';
  const stats = summarizeFocusHistory(list, day);
  return `<div class="card" style="margin-top:24px" id="insights-focus">
    <h2 style="font-size:1.25rem">Focus sessions</h2>
    <p class="mut">${stats.totalSessions} ${stats.totalSessions === 1 ? 'session' : 'sessions'} completed · ${stats.totalMinutes} total minutes focused (Today: ${stats.todaySessions} · ${stats.todayMinutes} min).</p>
    <ol class="fh-list">${list.slice().reverse().slice(0, 10).map(entry => `<li><b>${entry.durationMinutes}-min focus</b> · <span class="mut">${esc(displaySessionTime(entry.completedAt))}</span></li>`).join('')}</ol>
  </div>`;

})();
 feat/estimated-vs-actual-time
if(!H.length)return `<div class="card" style="max-width:560px;margin:auto;text-align:center"><div aria-hidden="true" style="font-size:3rem">📈</div><h1 style="font-size:1.75rem">No history yet</h1><p class="mut">Complete a few days with Sprout and patterns appear here.</p><button class="b" data-a="demo">Load demo week</button></div>${subjectCard()}${timeUsageSection()}${workloadSection()}${achievementSection()}${focusCard}`;
const mx=Math.max(...H.map(x=>x.n),1),best=H.reduce((a,b)=>b.n>a.n?b:a),low=H.filter(x=>x.e==='Low'),avg=low.length?Math.round(low.reduce((s,x)=>s+x.n,0)/low.length):0,tm=(S.time||'Morning').toLowerCase();
return `<h1>Your week</h1><div class="card"><p style="font-size:1.25rem"><b>You focus best on ${FULL[best.d]} ${tm}s.</b> <span class="mut">${low.length?`Even on Low days you finished about ${avg} tasks. Small steps add up.`:''}</span></p><svg class="chart" viewBox="0 0 420 220" role="img" aria-label="Tasks completed per day: ${H.map(x=>`${x.d} ${x.n} tasks on a ${x.e} day`).join(', ')}" style="width:100%;max-width:640px">${H.map((x,i)=>{const h=x.n/mx*140,X=14+i*58;const fill=x.e==='Great'?'var(--btn)':x.e==='Okay'?'var(--leaf)':'var(--coral)';return `<rect x="${X}" y="${170-h}" width="40" height="${h}" rx="8" fill="${fill}" ${x.e==='Low'?'stroke="var(--ink)" stroke-dasharray="4 3"':''}/><text x="${X+20}" y="${164-h}" text-anchor="middle">${x.n}</text><text x="${X+20}" y="190" text-anchor="middle">${x.d}</text><text x="${X+20}" y="208" text-anchor="middle" style="font-weight:600">${x.e[0]}</text>`}).join('')}</svg><p class="mut" style="font-size:.875rem;margin:8px 0 0">Bars show tasks completed. L = Low, O = Okay, G = Great energy. Low-energy bars have a dashed outline.</p></div>${subjectCard()}${timeUsageSection()}${workloadSection()}${achievementSection()}${focusCard}`},
plan:()=>{const ed=S._ed,ib='class="b o" style="padding:0 14px;min-width:48px"';

 feature/study-pattern-prediction

if (!H.length) return `
  <div class="card" style="max-width:560px;margin:auto;text-align:center">
    <div aria-hidden="true" style="font-size:3rem">📈</div>
    <h1 style="font-size:1.75rem">No history yet</h1>
    <p class="mut">Complete a few days with Sprout and patterns appear here.</p>
    <button class="b" data-a="demo">Load demo week</button>
  </div>
  ${studyPatternsSection()}
  ${subjectCard()}
  ${workloadSection()}
  ${achievementSection()}
  ${focusCard}`;

const mx = Math.max(...H.map(x => x.n), 1),
  best = H.reduce((a, b) => b.n > a.n ? b : a),
  low = H.filter(x => x.e === 'Low'),
  avg = low.length
    ? Math.round(low.reduce((s, x) => s + x.n, 0) / low.length)
    : 0;
return `<h1>Your week</h1><div class="card"><p style="font-size:1.25rem"><b>Your highest recorded daily completion count was ${best.n} tasks on ${FULL[best.d]}.</b> <span class="mut">${low.length?`Even on Low days you finished about ${avg} tasks. Small steps add up.`:''}</span></p><svg class="chart" viewBox="0 0 420 220" role="img" aria-label="Tasks completed per day: ${H.map(x=>`${x.d} ${x.n} tasks on a ${x.e} day`).join(', ')}" style="width:100%;max-width:640px">${H.map((x,i)=>{const h=x.n/mx*140,X=14+i*58;const fill=x.e==='Great'?'var(--btn)':x.e==='Okay'?'var(--leaf)':'var(--coral)';return `<rect x="${X}" y="${170-h}" width="40" height="${h}" rx="8" fill="${fill}" ${x.e==='Low'?'stroke="var(--ink)" stroke-dasharray="4 3"':''}/><text x="${X+20}" y="${164-h}" text-anchor="middle">${x.n}</text><text x="${X+20}" y="190" text-anchor="middle">${x.d}</text><text x="${X+20}" y="208" text-anchor="middle" style="font-weight:600">${x.e[0]}</text>`}).join('')}</svg><p class="mut" style="font-size:.875rem;margin:8px 0 0">Bars show tasks completed. L = Low, O = Okay, G = Great energy. Low-energy bars have a dashed outline.</p></div>${studyPatternsSection()}${subjectCard()}${workloadSection()}${achievementSection()}${focusCard}`},
plan:()=>{const ed=S._ed,ib='class="b o" style="padding:0 14px;min-width:48px"';

if(!H.length)return `<div class="card" style="max-width:560px;margin:auto;text-align:center"><div aria-hidden="true" style="font-size:3rem">📈</div><h1 style="font-size:1.75rem">No history yet</h1><p class="mut">Complete a few days with Sprout and patterns appear here.</p><button class="b" data-a="demo">Load demo week</button></div>${subjectCard()}${workloadSection()}${achievementSection()}${focusCard}`;
const mx=Math.max(...H.map(x=>x.n),1),best=H.reduce((a,b)=>b.n>a.n?b:a),low=H.filter(x=>x.e==='Low'),avg=low.length?Math.round(low.reduce((s,x)=>s+x.n,0)/low.length):0,tm=(S.time||'Morning').toLowerCase();
return `<h1>Your week</h1><div class="card"><p style="font-size:1.25rem"><b>You focus best on ${FULL[best.d]} ${tm}s.</b> <span class="mut">${low.length?`Even on Low days you finished about ${avg} tasks. Small steps add up.`:''}</span></p><svg class="chart" viewBox="0 0 420 220" role="img" aria-label="Tasks completed per day: ${H.map(x=>`${x.d} ${x.n} tasks on a ${x.e} day`).join(', ')}" style="width:100%;max-width:640px">${H.map((x,i)=>{const h=x.n/mx*140,X=14+i*58;const fill=x.e==='Great'?'var(--btn)':x.e==='Okay'?'var(--leaf)':'var(--coral)';return `<rect x="${X}" y="${170-h}" width="40" height="${h}" rx="8" fill="${fill}" ${x.e==='Low'?'stroke="var(--ink)" stroke-dasharray="4 3"':''}/><text x="${X+20}" y="${164-h}" text-anchor="middle">${x.n}</text><text x="${X+20}" y="190" text-anchor="middle">${x.d}</text><text x="${X+20}" y="208" text-anchor="middle" style="font-weight:600">${x.e[0]}</text>`}).join('')}</svg><p class="mut" style="font-size:.875rem;margin:8px 0 0">Bars show tasks completed. L = Low, O = Okay, G = Great energy. Low-energy bars have a dashed outline.</p></div>${subjectCard()}${workloadSection()}${achievementSection()}${focusCard}`},
plan:()=>{const ed=S._ed,ib='class="b o plan-task-btn"';


const hasActiveFilters =
  taskFilters.search.trim() !== '' ||
  taskFilters.subject !== 'all' ||
  taskFilters.status !== 'all' ||
  taskFilters.priorities.length !== 3 ||
  taskFilters.sortDuration !== 'default' ||
  taskFilters.sortPriority !== 'default';

const subjects = [...new Set(S.tasks.map(t => t.s).filter(Boolean))].sort();

const filteredTasks = filterAndSortTasks(S.tasks, taskFilters);
 feat/estimated-vs-actual-time
const row=(t,i)=>ed===t.id?`<li><form data-a="save" data-v="${esc(t.id)}" data-occurrence="${occurrenceKey(t) || ''}" class="task-editor"><label class="f" for="e1">Task</label><input id="e1" name="t" type="text" value="${esc(t.t)}" required><label class="f" for="e2">Subject</label><input id="e2" name="s" type="text" value="${esc(t.s)}"><label class="f" for="e3">Minutes (5 to 180)</label><input id="e3" name="m" type="text" inputmode="numeric" value="${esc(t.m||25)}"><label class="f" for="e4">Tiny first step (shown on Low days)</label><input id="e4" name="tiny" type="text" value="${esc(t.tiny)}">${priorityFields(t)}${noteField(t)}${actualTimeField(t)}${repeatFields(t)}<div class="row" style="margin-top:8px"><button class="b" type="submit">Save</button><button class="b o" type="button" data-a="cx">Cancel</button></div></form></li>`:`<li style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 16px"><span data-summary="${i}" style="flex:1;min-width:180px">${planSummary(t)}</span><button ${ib} id="u${esc(t.id)}" data-a="up" data-v="${esc(t.id)}" aria-label="Move ${esc(t.t)} up" ${!hasActiveFilters && i > 0 ? '' : 'disabled'}>↑</button><button ${ib} id="n${esc(t.id)}" data-a="dn" data-v="${esc(t.id)}" aria-label="Move ${esc(t.t)} down" ${!hasActiveFilters && i < S.tasks.length - 1 ? '' : 'disabled'}>↓</button><button ${ib} id="ed${esc(t.id)}" data-a="ed" data-v="${esc(t.id)}" aria-label="Edit ${esc(t.t)}">Edit</button><button ${ib} id="x${esc(t.id)}" data-a="del" data-v="${esc(t.id)}" aria-label="Delete ${esc(t.t)}${t.recurrence?' and stop repeats':''}">Delete${t.recurrence?' and stop repeats':''}</button></li>`;

const row=(t,i)=>ed===t.id?`<li><form data-a="save" data-v="${esc(t.id)}" data-occurrence="${occurrenceKey(t) || ''}" class="task-editor"><label class="f" for="e1">Task</label><input id="e1" name="t" type="text" value="${esc(t.t)}" required><label class="f" for="e2">Subject</label><input id="e2" name="s" type="text" value="${esc(t.s)}"><label class="f" for="e3">Minutes (5 to 180)</label><input id="e3" name="m" type="text" inputmode="numeric" value="${esc(t.m||25)}"><label class="f" for="e4">Tiny first step (shown on Low days)</label><input id="e4" name="tiny" type="text" value="${esc(t.tiny)}">${priorityFields(t)}${noteField(t)}${repeatFields(t)}<div class="row" style="margin-top:8px"><button class="b" type="submit">Save</button><button class="b o" type="button" data-a="cx">Cancel</button></div></form></li>`:`<li class="plan-task-item"><span class="plan-task-summary" data-summary="${i}">${planSummary(t)}</span><div class="row plan-task-actions"><button ${ib} id="u${esc(t.id)}" data-a="up" data-v="${esc(t.id)}" aria-label="Move ${esc(t.t)} up" ${!hasActiveFilters && i > 0 ? '' : 'disabled'}>↑</button><button ${ib} id="n${esc(t.id)}" data-a="dn" data-v="${esc(t.id)}" aria-label="Move ${esc(t.t)} down" ${!hasActiveFilters && i < S.tasks.length - 1 ? '' : 'disabled'}>↓</button><button ${ib} id="ed${esc(t.id)}" data-a="ed" data-v="${esc(t.id)}" aria-label="Edit ${esc(t.t)}">Edit</button><button ${ib} id="x${esc(t.id)}" data-a="del" data-v="${esc(t.id)}" aria-label="Delete ${esc(t.t)}${t.recurrence?' and stop repeats':''}">Delete${t.recurrence?' and stop repeats':''}</button></div></li>`;

return `<div style="max-width:760px;margin:auto"><h1>My tasks</h1><p class="mut" style="font-size:1.25rem">Add, edit and reorder your own tasks. Today recommends 2 tasks on Low days and 4 on Okay days. Reordering here keeps your own list separate.</p>
<form class="card single-task" data-a="single">
  <h2>Add a task</h2>
  <div class="row">
    <label>Task   <input id="single-title"name="t" type="text" required aria-describedby="new-error"><span id="new-error" class="field-err" role="alert"></span></label>
    <label>Subject (optional)<input name="s" type="text"></label>
  </div>
    <div class="row">
    <label>Estimated minutes (5 to 180)<input name="m" type="text" inputmode="numeric" value="25"></label>
    <label>Actual minutes (optional)<input name="actualM" type="text" inputmode="numeric" placeholder="e.g. 30" style="min-width: 120px;"></label>
  </div>
  ${priorityFields()}
  ${repeatFields()}
  <button class="b" type="submit">Add task</button>
</form>
<details class="card ai-planner" id="ai-planner" ${aiState.open ? 'open' : ''}>
  ${aiPlannerInner()}
</details>
<form data-a="bulk" class="card" style="margin-bottom:24px">
  <label class="f" for="bk">Add several tasks at once</label>
  <p class="mut" id="bk-hint" style="font-size:.875rem;margin:0 0 8px">
    One per line. Optional format: <code>Subject: task | minutes | tiny first step</code>
  </p>
  <textarea
    id="bk"
    rows="5"
    aria-describedby="bk-hint bk-error"
    placeholder="Maths: Practise integration | 30 | Solve one example&#10;Read chapter 5&#10;History: Revise dates | 20"
  ></textarea>
  <p id="bk-error" class="field-err" role="alert"></p>
  <div class="row" style="margin-top:12px">
    <button class="b" type="submit">Add tasks</button>
    <button class="b o" type="button" data-a="demo">Load demo tasks</button>
  </div>
</form>
<section class="card task-filter-panel" aria-labelledby="task-filter-title">
    <div class="task-filter-heading">
      <h2 id="task-filter-title">Find and organise tasks</h2>
      <p>Search, filter and sort your study tasks</p>
    </div>

    <div class="task-search-wrap">
      <span aria-hidden="true">⌕</span>
      <input
        id="task-search"
        type="search"
        placeholder="Search by task title..."
        value="${esc(taskFilters.search)}"
        aria-label="Search tasks by title"
      >
    </div>

    <div class="task-filter-grid">
      <div class="task-filter-group">
        <div class="task-filter-label">
          <span class="filter-icon" aria-hidden="true">▤</span>
          <div><h3>Subject</h3><p>Choose a subject</p></div>
        </div>
        <select data-task-filter="subject">
          <option value="all">All subjects</option>
          ${subjects.map(subject =>
            `<option value="${esc(subject)}"
              ${taskFilters.subject === subject ? 'selected' : ''}>
              ${esc(subject)}
            </option>`
          ).join('')}
        </select>
      </div>

      <div class="task-filter-group">
        <div class="task-filter-label">
          <span class="filter-icon" aria-hidden="true">✓</span>
          <div><h3>Completion</h3><p>Filter by status</p></div>
        </div>
        <div class="task-pill-group">
          ${['all', 'completed', 'pending'].map(value => `
            <label class="task-pill">
              <input type="radio" name="task-status"
                data-task-filter="status" value="${value}"
                ${taskFilters.status === value ? 'checked' : ''}>
              <span>${value === 'all' ? 'All' : value === 'completed' ? 'Complete' : 'Pending'}</span>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="task-filter-group">
        <div class="task-filter-label">
          <span class="filter-icon" aria-hidden="true">⚑</span>
          <div><h3>Priority</h3><p>Filter by urgency</p></div>
        </div>
        <div class="task-pill-group priority-pills">
          ${['all', 'high', 'medium', 'low'].map(value => `
            <label class="task-pill">
              <input type="checkbox"
                data-priority-filter="${value}"
                ${value === 'all'
                  ? taskFilters.priorities.length === 3 ? 'checked' : ''
                  : taskFilters.priorities.includes(value) ? 'checked' : ''}>
              <span>${value === 'all' ? 'All' : value[0].toUpperCase() + value.slice(1)}</span>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="task-sort-section">
        <div class="task-filter-label">
          <span class="filter-icon" aria-hidden="true">↕</span>
          <div><h3>Sort by Duration</h3><p>Arrange by time required</p></div>
        </div>
        <select data-task-filter="sortDuration">
          <option value="default" ${taskFilters.sortDuration === 'default' ? 'selected' : ''}>Default order</option>
          <option value="asc" ${taskFilters.sortDuration === 'asc' ? 'selected' : ''}>Shortest first</option>
          <option value="desc" ${taskFilters.sortDuration === 'desc' ? 'selected' : ''}>Longest first</option>
        </select>
      </div>
    </div>

    <div class="task-filter-footer">
      <span class="mut" aria-live="polite">
        Showing ${filteredTasks.length} of ${S.tasks.length} tasks
      </span>
      <button type="button" class="b o" data-a="clear-task-filters">
        Clear filters
      </button>
    </div>
  </section>
  <div class="row" style="justify-content:space-between;margin-bottom:12px">
  <h2 id="tasks-title" tabindex="-1" style="margin:0;font-size:1.25rem">Your tasks (${S.tasks.length})</h2>
  <span class="row"><button class="b o" data-a="rst">Reset progress</button><button id="clear-all" class="b o" data-a="clr">${S._cf?'Tap again to delete all':'Clear all'}</button>
  </span>
</div>
${
  !S.tasks.length
    ? `<div class="card" style="text-align:center">
        <h2>No tasks yet</h2>
        <p class="mut">Paste a few lines above to get started.</p>
      </div>`
    : filteredTasks.length
      ? `<ul class="tl">${filteredTasks.map(task =>
          row(task, S.tasks.indexOf(task))
        ).join('')}</ul>`
      : `<div class="card" style="text-align:center">
          <h2>No matching tasks</h2>
          <p class="mut">Try changing your search or filters.</p>
        </div>`
}
${subjectColorPanel()}
${completionLog()}
<section class="card" style="margin-top:24px" aria-labelledby="backup-title">
  <h2 id="backup-title" style="font-size:1.25rem;margin-top:0">Backup &amp; restore</h2>
  <p class="mut" style="margin:0 0 12px">Export a JSON backup of your study data, or restore a validated backup without overwriting existing data on errors.</p>
  <div class="row" style="gap:12px;align-items:center;flex-wrap:wrap">
    <button class="b o" type="button" id="export-backup" data-a="export-backup">Export backup (JSON)</button>
    <label class="b o" for="import-backup-file" style="cursor:pointer">Import backup (JSON)</label>
    <input id="import-backup-file" type="file" accept=".json,application/json" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)" />
  </div>
  <div id="backup-feedback" style="margin-top:12px"></div>
</section>
<div class="row" style="margin-top:24px"><a class="b o" href="#/onboard">Edit my name, subjects and study time</a><a class="b" href="#/checkin">Back to my day</a></div></div>`},
design:()=>`<div style="max-width:760px;margin:auto"><h1>Design decisions</h1><h2>The problem</h2><p>Students abandon planners because long lists feel like accusations on low-energy days. Guilt leads to avoidance, avoidance leads to quitting.</p><h2>Personas</h2><div class="grid"><div class="card"><h3>Meera, 19, first-year engineering</h3><p class="mut" style="margin:0">Juggles six subjects and variable sleep. Needs permission to do less on bad days without feeling behind.</p></div><div class="card"><h3>Sam, 21, dyslexia, final-year</h3><p class="mut" style="margin:0">Dense screens tire him. Needs adjustable type, spacing and a way to hide clutter.</p></div></div><h2 style="margin-top:32px">Why each choice</h2><ul><li><b>Energy check-in first:</b> the plan follows the person, not the reverse.</li><li><b>Max two tiny steps on Low days:</b> lowers the barrier to starting; whitespace and soft surfaces lower visual load.</li><li><b>A plant, not a score:</b> growth feedback rewards progress without punishing missed days.</li><li><b>Accessibility panel on every page:</b> settings persist and include dyslexia mode, text size, high contrast, reduced motion and calm mode.</li><li><b>Never colour alone:</b> chips show ✓, done tasks show “Done ✓”, chart bars carry letters and patterns.</li><li><b>Your tasks, your words:</b> add many tasks at once, edit any detail and reorder; the top of the list is what appears on Low days.</li><li><b>Focus mode:</b> one number, big and readable; a break button removes the guilt of stopping.</li></ul></div>`
};
/* ---- Router ---- */
let T={on:false},lastStage=0;
const NAVL=[['today','Today'],['plan','My tasks'],['week','Weekly plan'],['calendar','Calendar'],['checkin','Check-in'],['insights','Insights'],['design','Design notes']];
// Name each page in the title and on <main>, which receives focus after navigation.
function namePage(v) {
  const name = v === 'onboard' ? `Set up, step ${(S._ob || 0) + 1} of 3`
    : v === 'focus' ? 'Focus timer' : NAVL.find(([route]) => route === v)?.[1];
  document.title = name ? name + ' – Sprout' : 'Sprout – a study planner that adapts to your energy';
  $('#main').setAttribute('aria-label', name || 'Welcome');
}
function draw(keep){reconcileDay();const r=location.hash.replace('#/','').split('?')[0];let v=V[r]?r:'';if((v==='today'||v==='focus')&&!S.energy){location.replace('#/checkin');return}
const id=keep&&document.activeElement&&document.activeElement.id;clearInterval(T.iv);
if(v==='focus'){
  if(!T.on){
    const restored=sanitizeActiveTimer(S.activeTimer);
    if(restored){
      T=restored;
    }else{
      const opts=activePomodoroOptions();
      T=newFocusTimer(opts.focusMinutes,{...opts,nowMs:Date.now()});
    }
    persistActiveTimer();
  }
}else{
  T={on:false};
}
$('#nav').innerHTML=(v===''||v==='onboard')?`<a href="#/design">Design notes</a><button type="button" class="lnk" data-a="ap" aria-haspopup="dialog"><span aria-hidden="true">♿</span> Accessibility</button>`:NAVL.map(x=>`<a href="#/${x[0]}" ${x[0]===v?'aria-current="page"':''} class="${x[0]==='insights'||x[0]==='design'?'ne':''}">${x[1]}</a>`).join('')+`<button type="button" class="lnk" data-a="ap" aria-haspopup="dialog"><span aria-hidden="true">♿</span> Accessibility</button>`;
const draft = keep && v === 'today' && $('#nt')?.value;
$('#main').innerHTML=V[v]();
 feat/24-study-goals
if (v === 'week') mountWeek($('#week'), S, day, { esc, displayDate, save: persist, say, subjectKey });
if (v === 'insights') mountGoals($('#main'), S, day, { displayDate, save: persist, say });

if (v === 'week') mountWeek($('#week'), S, day, {
  esc, displayDate, save: persist, say, subjectKey,
  onPlanUpdate: () => {
    const badgeNames = awardBadges();
    if (badgeNames.length) {
      persist();
      announceBadges(badgeNames);
    }
  },
});
if (v === 'calendar') mountCalendar($('#calendar'), S, day, {
  esc, displayDate, subjectDot, say,
  onToggle: (task, checked, occKey) => {
    const now = new Date();
    reconcileDay(now);
    if (!changeCompletion(task, checked, occKey, now)) {
      draw(true);
      return;
    }
    const badgeNames = checked ? awardBadges() : [];
    logDay(now);
    save();
    say(`${task.t} ${checked ? 'marked done' : 'marked not done'}.${badgeNames.length ? ` Badge earned: ${badgeNames.join(', ')}.` : ''}`);
    draw(true);
  },
});

namePage(v);
// The focus page covers the header, so keep hidden links out of the Tab order.
$('#hd').toggleAttribute('inert', v === 'focus');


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
function paintReminder(){
  const box=$('#br');
  if(!box)return;
  const next=trackFocus(S.breakReminder,T,Date.now());
  if(JSON.stringify(next)!==JSON.stringify(S.breakReminder)){S.breakReminder=next;save()}
  const show=T.mode==='focus'&&shouldRemind(next);
  if(show===!box.hidden)return; // only redraw on change, so it is announced once
  box.hidden=!show;
  box.innerHTML=show?`<p>You have focused for ${Math.floor(next.focused/60)} min. A ${recommendedBreakType(T)} break could help.</p><div class="row" style="justify-content:center"><button type="button" class="b" data-a="brk">Take a break</button><button type="button" class="b o" data-a="br-dismiss">Dismiss</button></div>`:'';
}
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
  paintReminder();
}
let lastAnnouncedMinute = null;
function tickCompletion(){
  if(T.mode==='focus'){
    const entry=recordSessionIfNeeded('completed');
    if(entry){
      const nextKind=recommendedBreakType(T);
      const nextMins=Math.round((nextKind==='long'?T.longBreak:T.shortBreak)/60);
      notifyCompletion(`Focus session complete. Nice work! Ready for a ${nextMins}-minute ${nextKind} break?`);
    }
  }else if(!T.recorded){
    T={...T,recorded:true};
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
function leaves(x,y,count=9){if(rm())return;for(let i=0;i<count;i++){const l=document.createElement('span');l.className='leaf';l.style.cssText=`left:${x}px;top:${y}px;--dx:${(Math.random()-.5)*180}px;--dy:${-40-Math.random()*120}px`;document.body.appendChild(l);setTimeout(()=>l.remove(),950)}}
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

function logDay(d){const k=localDateKey(d);S.hist=S.hist.filter(x=>x.k!==k);S.hist.push({k,d:d.toLocaleDateString('en-US',{weekday:'short'}),e:EN[S.energy].t,energyVerified:S.energyDate===k,n:shown().filter(x=>x.done).length});S.hist=S.hist.slice(-7)}
function demo(){S.recommendationOrder=null;expanded=false;const firstId=freshId();S.completionHistory=[];S.demoMode=true;S.name=S.name||'Alex';S.subs=S.subs.length?S.subs:['Biology','Maths','Physics'];S.tasks=SEED.map((t,i)=>({...t,id:firstId+i}));S.hist=HIST;S.streak=4;S.energy=null;save();location.hash='#/checkin';draw()}

let pendingUndo = null, undoTimer = null;

function hideUndoToast() {
  clearTimeout(undoTimer);
  undoTimer = null;
  pendingUndo = null;
  const el = $('#undo-toast');
  if (el) el.remove();
}

function showUndoToast(task, occurrence) {
  hideUndoToast();
  pendingUndo = { taskId: task.id, title: task.t, occurrenceKey: occurrence || '' };
  const toast = document.createElement('div');
  toast.id = 'undo-toast';
  toast.className = 'undo-toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML = `<span>Completed <b>${esc(task.t)}</b></span>
    <div class="row" style="gap:8px">
      <button type="button" class="b o" data-a="undo-tog" aria-label="Undo completing ${esc(task.t)}">Undo</button>
      <button type="button" class="lnk" data-a="undo-dismiss" aria-label="Dismiss notification">✕</button>
    </div>`;
  document.body.appendChild(toast);
  undoTimer = setTimeout(hideUndoToast, 5000);
}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;
if (a === 'clear-task-filters') {
  taskFilters = {
    search: '',
    subject: 'all',
    status: 'all',
    priorities: ['low', 'medium', 'high'],
    sortDuration: 'default',
    sortPriority: 'default'
  };

  draw();
  return;
}
if(a==='demo')demo();
else if(a==='fresh'){
  if(S.demoMode){
    S.completionHistory=[];
    S.tasks=S.tasks.map(
      ({completedOn,nextScheduledFor,...task})=>({
        ...task,
        done:false
      })
    );

    // Prevent an active demo timer from carrying over.
    clearInterval(T.iv);
    T={on:false};
    S.activeTimer=null;
  }

  S.demoMode=false;
  S._ob=0;
  save();
  location.hash='#/onboard';
}
 feat/estimated-vs-actual-time


 feature/study-pattern-prediction




else if (a === 'undo-tog') {
  if (!pendingUndo) return;
  const { taskId, occurrenceKey: occKey } = pendingUndo;
  hideUndoToast();
  const now = new Date();
  reconcileDay(now);
  const task = S.tasks.find(item => item.id == taskId);
  if (!task || !changeCompletion(task, false, occKey, now)) {
    draw(true);
    return;
  }
  logDay(now);
  save();
  const tasks = shown();
  say(`Undid ${task.t}. ${tasks.filter(t => t.done).length} of ${tasks.length} tasks complete.`);
  draw(true);
}
else if (a === 'undo-dismiss') {
  hideUndoToast();
}


else if(a==='ap'){panel();openDialog($('#ap'))}else if(a==='apx')$('#ap').close();else if(a==='apr'){S.set={...DEF.set};save();apply();panel()}

else if(a==='dup-confirm')$('#dup-dialog').close('confirm')
else if(a==='dup-cancel')$('#dup-dialog').close('cancel')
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
else if (a === 'energy') {
  expanded = false;
  S.energy = v;
  S.energyDate = localDateKey(new Date());
  // Insights retains seven activity days. Keep today's check-in and up to 28 prior dates separately.
  if (!S.demoMode) {
    const previous = Array.isArray(S.energyCheckins)
      ? S.energyCheckins
      : [];

    S.energyCheckins = previous
      .filter(row => row?.k !== S.energyDate)
      .slice(-28);

    S.energyCheckins.push({
      k: S.energyDate,
      e: v,
    });
  }
  save();
  location.hash = '#/today';
}
else if(a==='up'||a==='dn'){const i=S.tasks.findIndex(x=>x.id==v),j=a==='up'?i-1:i+1;if(j>=0&&j<S.tasks.length){S.tasks=moveTask(S.tasks,v,a==='up'?-1:1);save();draw(true);focusFirst((a==='up'?'#u':'#n')+v,(a==='up'?'#n':'#u')+v);say('Moved '+(a==='up'?'up':'down'))}}
else if(a==='ed'){S._ed=+v;draw(true);$('#e1').focus()}
else if(a==='cx'){const id=S._ed;S._ed=null;draw(true);focusFirst('#ed'+id)}
else if(a==='del'){const i=S.tasks.findIndex(x=>x.id==v),t=S.tasks[i];S.tasks=deleteTask(S.tasks,v);save();draw(true);const next=S.tasks[i]||S.tasks[i-1];focusFirst(next?'#ed'+next.id:'#tasks-title','#tasks-title');say('Deleted '+t.t)}
else if(a==='rst'){
  hideUndoToast();
  const now = new Date();
  reconcileDay(now);
  for (const task of S.tasks) {
    if (task.recurrence) changeCompletion(task, false, occurrenceKey(task), now);
    else task.done = false;
  }
  if (S.energy && S.hist.some(entry => entry.k === day)) logDay(now);
  save();draw(true);say('Progress reset')
}
else if(a==='clr'){hideUndoToast();if(S._cf){S.tasks=[];S.recommendationOrder=null;expanded=false;S._cf=false;save();say('All tasks deleted')}else{S._cf=true;say('Tap again to delete all tasks')}draw(true)}
else if(a==='sub'){S.subs=S.subs.includes(v)?S.subs.filter(x=>x!==v):[...S.subs,v];save();draw(true)}
else if(a==='time'){S.time=v;save();draw(true)}
else if(a==='next'){const n=$('#nm');if(n)S.name=n.value.trim();if((S._ob||0)<2){S._ob=(S._ob||0)+1;draw()}else{S._ob=0;save();location.hash=S.tasks.length?'#/checkin':'#/plan'}}
else if(a==='back'){const n=$('#nm');if(n)S.name=n.value.trim();S._ob--;draw()}
else if(a==='skip'){S._ob=0}
else if(a==='ai-add-sub'){
  aiState.open=true;
  ensureAiSubjects().push({name:'',priority:'medium',deadline:''});
  refreshAiPlanner();
  const idx=aiState.subjects.length-1;
  document.getElementById('ai-sub-name-'+idx)?.focus();
}
else if(a==='ai-remove-sub'){
  const idx=Number(v);
  const subs=ensureAiSubjects();
  if(subs.length>1)subs.splice(idx,1);
  aiState.open=true;
  refreshAiPlanner();
  $('#ai-sub-name-0')?.focus();
}
else if(a==='ai-remove-item'){
  if(!aiState.draft)return;
  aiState.draft.items.splice(Number(v),1);
  aiState.open=true;
  refreshAiPlanner();
  const left=aiState.draft.items.length;
  focusFirst(left?`[data-a="ai-remove-item"][data-v="${Math.min(Number(v),left-1)}"]`:'[data-a="ai-regenerate"]');
  say('Draft task removed');
}
else if(a==='ai-discard'){
  aiState.draft=null;
  aiState.error='';
  aiState.open=true;
  refreshAiPlanner();
  say('Draft plan discarded');
  $('#ai-goals')?.focus();
}
else if(a==='ai-regenerate'){
  runAiGeneration();
}
else if(a==='ai-save'){
  if(!aiState.draft)return;
  const created=planItemsToTasks(aiState.draft.items,()=>freshId());
  if(!created.length){
    aiState.error='Select at least one task to save.';
    refreshAiPlanner();
    return;
  }
  confirmDuplicateTasks(created, 'Add', () => {
    S.tasks.push(...created);
    aiState.draft=null;
    aiState.error='';
    aiState.open=false;
    save();
    draw(true);
    say(`${created.length} ${created.length===1?'task':'tasks'} added from study plan`);
    $('#single-title')?.focus();
  });
}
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
else if(a==='wl-dismiss'){
  S.workload = dismissWorkloadSuggestion(S.workload, v, day);
  persist();
  draw(true);
  focusFirst('#workload-title', '#wl-today-title', '#study-recommendations', '#main');
  say('Workload suggestion dismissed');
}
else if(a==='wl-restore'){
  S.workload = restoreWorkloadSuggestions(S.workload);
  persist();
  draw(true);
  focusFirst('#workload-title', '#main');
  say('Dismissed workload suggestions restored');
}
else if(a==='export-backup'){
  const backup = createStudyBackup(S);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sprout-backup-${localDateKey(new Date())}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  const fb = $('#backup-feedback');
  if (fb) fb.innerHTML = '<p role="status" class="mut" style="margin:0">Backup downloaded.</p>';
  say('Study backup downloaded');
}
else if(a==='br-dismiss'){
  S.breakReminder=dismissReminder(S.breakReminder);
  save();
  paint();
  $('#pb')?.focus();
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
  const fromReminder=b.closest('#br');
  say(wasFocus?`${T.breakType==='long'?'Long':'Short'} break started. ${mins} minutes.`:'Back to focus.');
  paint();
  if(fromReminder)$('#pb').focus();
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
  focusFirst('#pomo-reset');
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
  focusFirst('#focus-history summary');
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
      if(document.activeElement===document.body)focusFirst('#notify-perm-btn','#timer-settings summary');
      say(permission==='granted'?'Browser notifications enabled':'Browser notifications not enabled');
    }).catch(()=>{
      const ts=$('#timer-settings');if(ts)ts.innerHTML=focusSettingsInner();
      say('Browser notifications not enabled. In-app alerts remain active.');
    });
  }catch{
    say('Browser notifications not enabled. In-app alerts remain active.');
  }
}
});
document.addEventListener('change', e => {
  const input = e.target;
  if (input.hasAttribute('data-br')) {
    S.breakReminder = normalizeReminder({ ...S.breakReminder, after: Number(input.value) });
    input.value = S.breakReminder.after;
    save();
    paint();
    return;
  }

  // Handle priority checkbox filters
  if (input.dataset.priorityFilter) {
    const value = input.dataset.priorityFilter;
    const allPriorities = ['low', 'medium', 'high'];

    if (value === 'all') {
      taskFilters.priorities = allPriorities;
    } else {
      const selected = new Set(taskFilters.priorities);

      if (input.checked) {
        selected.add(value);
      } else {
        selected.delete(value);
      }

      // Never leave every priority unchecked.
      taskFilters.priorities = selected.size
        ? allPriorities.filter(priority => selected.has(priority))
        : allPriorities;
    }

    draw(true);
    return;
  }

  // Handle task filter dropdowns
  if (input.dataset.taskFilter) {
    taskFilters[input.dataset.taskFilter] = input.value;
    draw(true);
    return;
  }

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
  if (input.dataset.aiSub) {
    const subs = ensureAiSubjects();
    const idx = Number(input.dataset.i);
    if (subs[idx]) subs[idx][input.dataset.aiSub] = input.value;
    aiState.error = '';
    const errEl = $('#ai-error');
    if (errEl) errEl.textContent = '';
    return;
  }
  if (input.dataset.aiEdit) {
    const item = aiState.draft?.items?.[Number(input.dataset.i)];
    if (!item) return;
    const field = input.dataset.aiEdit;
    if (field === 'included') item.included = input.checked;
    else if (field === 'm') item.m = Math.min(180, Math.max(5, parseInt(input.value, 10) || 25));
    else item[field] = input.value;
    const budget = $('#ai-budget');
    if (budget && aiState.draft) {
      const total = aiDraftTotal(aiState.draft);
      const over = total > aiState.draft.availableMinutes;
      const count = aiState.draft.items.filter(x => x.included !== false).length;
      budget.className = over ? 'ai-warn' : 'mut';
      budget.textContent = `Selected: ${total} min of ${aiState.draft.availableMinutes} min available (${count} ${count === 1 ? 'task' : 'tasks'})${over ? ' · Over your time limit — adjust minutes or uncheck an item.' : ''}`;
      const saveBtn = $('#ai-save-btn');
      if (saveBtn) saveBtn.disabled = count === 0;
    }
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

    const badgeNames = input.checked ? awardBadges() : [];
  logDay(now);
  save();
  if (input.checked) {
    const rect = input.getBoundingClientRect();
    leaves(rect.left + 14, rect.top + 14, badgeNames.length ? 18 : 9);
    showUndoToast(task, input.dataset.occurrence);
  } else if (pendingUndo && pendingUndo.taskId == task.id) {
    hideUndoToast();
  }



  const tasks = shown();
  say(`${task.t} ${input.checked ? 'marked done' : 'marked not done'}. ${tasks.filter(t => t.done).length} of ${tasks.length} tasks complete.${badgeNames.length ? ` Badge earned: ${badgeNames.join(', ')}.` : ''}`);
  draw(true);

});
document.addEventListener('input', e => {
  const t = e.target;

  // Live task search
  if (t.id === 'task-search') {
    const cursorStart = t.selectionStart;
    const cursorEnd = t.selectionEnd;

    taskFilters.search = t.value;
    draw(true);

    const searchInput = $('#task-search');

    if (searchInput) {
      searchInput.focus();
      searchInput.setSelectionRange(cursorStart, cursorEnd);
    }

    return;
  }
    // Keep AI planner inputs synchronized with their state.
  if (t.id === 'nt' || t.id === 'bk') {
    fieldError(t);
    return;
  }

  if (t.id === 'ai-goals') {
    aiState.goals = t.value;
    return;
  }

  if (t.id === 'ai-hours') {
    aiState.availableHours = t.value;
    return;
  }

  if (t.id === 'ai-energy') {
    aiState.energy = t.value;
    return;
  }

  if (t.dataset.aiSub) {
    const subs = ensureAiSubjects();
    const idx = Number(t.dataset.i);

    if (subs[idx]) {
      subs[idx][t.dataset.aiSub] = t.value;
    }

    return;
  }

  if (t.dataset.aiEdit && t.dataset.aiEdit !== 'included') {
    updateAiDraftItem(t);
    return;
  }

  // Existing settings input handling
  const k = t.dataset.set;
  if (!k) return;

  S.set[k] = t.type === 'checkbox'
    ? t.checked
    : t.type === 'range'
      ? +t.value
      : t.value;

  if (k === 'size') $('#szv').textContent = t.value;

  save();
  apply();
});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,a=f.dataset.a;
if(a==='add'){const n=parse($('#nt').value);if(!n.length){fieldError($('#nt'),'Enter a task name.');return}confirmDuplicateTasks(n,'Add',()=>{S.tasks.push(...n);save();draw();$('#nt').focus();say('Task added')})}
else if(a==='bulk'){const n=parse($('#bk').value);if(!n.length){fieldError($('#bk'),'Type at least one task, one per line.');return}confirmDuplicateTasks(n,'Add',()=>{S.tasks.push(...n);save();draw(true);$('#bk').focus();say(n.length+' tasks added')})}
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
else if (a === 'ai-generate') {
  const data = new FormData(f);

  aiState.goals = String(data.get('goals') || '');
  aiState.availableHours = String(data.get('availableHours') || '');
  aiState.energy = String(data.get('energy') || '');

  aiState.subjects = [...f.querySelectorAll('[data-ai-sub-row]')].map(row => ({
    name: row.querySelector('[data-ai-sub="name"]').value.trim(),
    priority: row.querySelector('[data-ai-sub="priority"]').value,
    deadline: row.querySelector('[data-ai-sub="deadline"]').value
  }));

  runAiGeneration();
}
});
document.addEventListener('keydown',e=>{
  const dialog = [...document.querySelectorAll('dialog[open]')].pop();
  if (dialog) {
    if (e.key === 'Escape') {
      e.preventDefault();
      dialog.close('cancel');
      return;
    }
    if (e.key === 'Tab') {
      const items = focusableInDialog(dialog);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        e.preventDefault(); first.focus();
      }
    }
    return;
  }
  // Escape leaves the timer, but not while someone is using its settings or history.
  if(e.key==='Escape'&&T.on&&!$('dialog[open]')&&!e.target.closest?.('.fs-panels'))location.hash='#/today';

  const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];
  if(!step||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||!e.target.matches?.('[role="radio"]'))return;
  e.preventDefault();
  const radios=[...e.target.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')];
  const next=radios[(radios.indexOf(e.target)+step+radios.length)%radios.length];
  next.focus();
  next.click();
});
// The router owns the hash, so move focus here instead of following "#main".
$('.skip').addEventListener('click',e=>{e.preventDefault();$('#main').focus();$('#main').scrollIntoView()});
// Keep focused controls clear of the sticky header, whose height varies with wrapping and text size.
if(typeof ResizeObserver!=='undefined'){
  new ResizeObserver(()=>{document.documentElement.style.scrollPaddingTop=$('#hd').offsetHeight+12+'px'}).observe($('#hd'));
}
addEventListener('pageshow', watchMidnight);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) watchMidnight();
});
watchMidnight();
const badgesOnLoad = awardBadges();
if (badgesOnLoad.length) {
  save();
  announceBadges(badgesOnLoad);
}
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
  if (input.id === 'import-backup-file') {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    file.text().then(raw => {
      const result = importStudyBackup(storage, raw, DEF, KEY);
      if (!result.ok) {
        const fb = $('#backup-feedback');
        if (fb) {
          fb.innerHTML = `<div role="alert" class="field-err"><p style="margin:0 0 6px"><strong>Import rejected — your existing data was not changed.</strong></p><ul style="margin:0;padding-left:20px">${result.errors.map(err => `<li>${esc(err)}</li>`).join('')}</ul></div>`;
        }
        say('Backup import failed. Existing data unchanged.');
        return;
      }
      S = result.data;
      apply();
      draw(true);
      const fb = $('#backup-feedback');
      if (fb) fb.innerHTML = '<p role="status" class="mut" style="margin:0">Backup imported successfully.</p>';
      say('Backup imported successfully');
    }).catch(() => {
      const fb = $('#backup-feedback');
      if (fb) fb.innerHTML = '<p role="alert" class="field-err" style="margin:0">Could not read the selected backup file. Your existing data was not changed.</p>';
      say('Could not read backup file');
    });
    return;
  }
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

document.addEventListener('change', e => {
  if (e.target.id !== 'study-task' || e.target.value === 'keep') return;
  const task = S.tasks.find(t => String(t.id) === e.target.value);
  T.taskId = task?.id;
  T.subject = task ? String(task.s || 'General').trim() || 'General' : undefined;
  persistActiveTimer();
});
