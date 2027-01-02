import { occurrenceKey } from './recurrence.js';
import { normalizeAvailability, planWeek } from './weekly-planner.js';
import { completedWeeklyPlanKeys } from './achievements.js';

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const energies = ['auto', 'low', 'okay', 'great'];
const priorities = ['low', 'medium', 'high'];
const reasons = {
  'no-eligible-day': 'No available day remains for this task.',
  'too-large': 'Too long for an available day. Increase your minutes or edit the task.',
  capacity: 'Not enough time left on the selected days.',
  deadline: 'This placement misses the deadline. Check earlier days or adjust availability.',
  unavailable: 'This day has no study time.',
  elapsed: 'This day has passed.',
  'outside-week': 'This date is outside the current week.',
  'before-occurrence': 'This repeat cannot start that early.',
};
const list = value => Array.isArray(value) ? value : [];
const options = (values, selected) => values.map(value =>
  `<option value="${value}" ${value === selected ? 'selected' : ''}>${value[0].toUpperCase() + value.slice(1)}</option>`).join('');

// Store preferences and manual intent only. Rebuild assignments from live tasks on every visit.
export function mountWeek(root, state, today, { esc, displayDate, save, say, subjectKey, onPlanUpdate }) {
  const saved = state.weekly;
  const generated = Array.isArray(saved?.availability);
  // Match the engine's first valid task per ID, including when restoring legacy data.
  const tasks = new Map();
  for (const task of state.tasks) {
    if (!Number.isSafeInteger(task.id) || tasks.has(task.id)) continue;
    if (task.recurrence == null || occurrenceKey(task)) tasks.set(task.id, task);
  }
  const names = new Map();
  for (const s of [...list(state.subs), ...Array.from(tasks.values(), t => t.s)]) {
    if (typeof s === 'string' && s.trim() && !names.has(subjectKey(s))) names.set(subjectKey(s), s.trim());
  }
  const subjects = [...names.values()];
  const weights = new Map(list(saved?.subjectPriorities).filter(pair =>
    Array.isArray(pair) && typeof pair[0] === 'string' && priorities.includes(pair[1])).map(([s, rank]) => [subjectKey(s), rank]));
  const settings = {
    availability: normalizeAvailability(saved?.availability),
    energyPreferences: weekdays.map((_, i) => {
      const level = saved?.energyPreferences?.[i];
      return energies.includes(level) ? level : 'auto';
    }),
    subjectPriorities: subjects.map(s => [s, weights.get(subjectKey(s)) ?? 'medium']),
  };
  // Use the same subject labels for scoring and form controls without editing My tasks.
  const candidates = Array.from(tasks.values(), t => ({ ...t, s: names.get(subjectKey(t.s)) }));
  const checkins = list(state.energyCheckins).filter(row => ['low', 'okay', 'great'].includes(row?.e));
  const recorded = new Set(checkins.map(row => row.k));
  const hist = checkins.concat(state.hist.filter(row => row.energyVerified !== false && !recorded.has(row.k)));
  const generate = (pins = [], excluded = []) =>
    planWeek({ ...state, ...settings, tasks: candidates, hist, today, pins, excluded });
  let plan = generate();
  const monday = plan.days[0].date;
  let plannedKeys = saved?.week === monday && Array.isArray(saved.plannedKeys)
    ? saved.plannedKeys.filter(key => typeof key === 'string')
    : [];
  if (saved?.week === monday) {
    plan = generate(list(saved.pins).filter(pin => typeof pin?.date === 'string'), list(saved.excluded));
  }
  root.innerHTML = `<h1>Weekly plan</h1>
    <p class="mut">${displayDate(monday)} – ${displayDate(plan.days[6].date)} · <a href="#/plan">Manage tasks</a></p>
    <form class="card week-settings">
      <details ${generated ? '' : 'open'}>
        <summary>Availability &amp; preferences</summary>
        <p>Enter minutes for each day. Use 0 for days off. Auto uses today's check-in and recent energy patterns when available.</p>
        <div class="pomo-grid">${weekdays.map((name, i) => `<div>
          <label>${name}<span class="sr"> minutes</span><input name="capacity" type="number" min="0" max="1440" step="1" required value="${settings.availability[i]}"></label>
          <label><span class="sr">${name} </span>Energy<select name="weekdayEnergy">${options(energies, settings.energyPreferences[i])}</select></label>
        </div>`).join('')}</div>
        ${subjects.length ? `<h2>Subject priorities</h2><div class="pomo-grid">${settings.subjectPriorities.map(([s, rank]) =>
          `<label>${esc(s)}<select name="subjectPriority">${options(priorities, rank)}</select></label>`).join('')}</div>` : ''}
      </details>
      <div class="row"><button class="b" id="generate-week">${generated ? 'Regenerate' : 'Generate plan'}</button>
      <span class="mut">Whole tasks only. Manual changes stay for this week.</span></div>
    </form>
    <div class="week-result"></div>`;
  const form = root.querySelector('form');
  const result = root.querySelector('.week-result');

  function taskRow({ key, date, reason }, index, group) {
    const [, id, occurrence] = key.split(':');
    const task = tasks.get(Number(id));
    const title = esc(task.t);
    const pinned = plan.pins.some(pin => pin.key === key);
    const action = (name, label, disabled = false) =>
      `<button class="lnk" data-week="${name}" aria-label="${label} ${title}" ${disabled ? 'disabled' : ''}>${label}</button>`;
    const destinations = plan.days.map((d, i) => d.date >= today && d.capacity && d.date !== date && (!occurrence || d.date >= occurrence)
      ? `<option value="${d.date}">${weekdays[i]}</option>` : '').join('');
    return `<li data-week-key="${key}" tabindex="-1">
      <strong>${title}</strong>
      <div class="mut">${esc(task.s)} · ${Number.isSafeInteger(task.m) && task.m > 0 ? task.m : 25} min${occurrence ? ' · Repeat ' + displayDate(occurrence) : ''}${task.deadline && (!occurrence || occurrence === task.scheduledFor) ? ' · Due ' + displayDate(task.deadline) : ''}${pinned ? ' · Pinned' : ''}</div>
      ${reason ? `<div class="week-warning">${date ? displayDate(date) + ' · ' : ''}${reasons[reason]}</div>` : ''}
      <div class="row">${plan.excluded.includes(key) ? action('restore', 'Restore') : `
        ${destinations ? `<select aria-label="Move ${title} to">${destinations}</select>${action('move', 'Move')}` : ''}
        ${date && !reason && group.length > 1 ? action('up', 'Up', !index) + action('down', 'Down', index === group.length - 1) : ''}
        ${pinned ? action('auto', 'Unpin') : ''}${action('remove', 'Remove')}`}
      </div><div role="alert" class="week-warning"></div>
    </li>`;
  }

  function render() {
    const section = (heading, rows) => rows.length
      ? `<section class="card"><h3>${heading}</h3><ul>${rows.map(taskRow).join('')}</ul></section>` : '';
    result.innerHTML = `<h2 tabindex="-1">This week · ${plan.assignments.length} scheduled</h2>
      ${state.tasks.length ? '' : '<p><a href="#/plan">Add tasks</a> to fill your week.</p>'}
      ${section('Review pinned tasks', plan.conflicts)}
      ${section('Unscheduled', plan.unscheduled)}
      <div class="grid week-days">${plan.days.map(({ date, minutes, capacity, energy }, i) => {
        const rows = plan.assignments.filter(row => row.date === date);
        const empty = date < today ? 'Past day' : capacity ? 'Nothing scheduled' : 'Day off';
        return `<section class="card" data-week-day="${date}">
          <h3>${weekdays[i]}${date === today ? ' · Today' : ''}</h3>
          <div class="mut">${displayDate(date)}${energy ? ' · ' + energy + ' energy' : ''}</div>
          <strong>${minutes} / ${capacity} min</strong>
          ${rows.length ? `<ul>${rows.map(taskRow).join('')}</ul>` : `<div class="mut">${empty}</div>`}
        </section>`;
      }).join('')}</div>
      ${section('Removed this week', plan.excluded.map(key => ({ key })))}`;
  }

  function update(next, message, key) {
    plan = next;
    const excluded = new Set(plan.excluded);
    plannedKeys = [...new Set([
      ...completedWeeklyPlanKeys(state.completionHistory, plannedKeys, new Date())
        .filter(plannedKey => !excluded.has(plannedKey)),
      ...plan.assignments.map(assignment => assignment.key),
    ])];
    const weekly = { ...settings, week: monday, pins: plan.pins, excluded: plan.excluded, plannedKeys };
    if (message || JSON.stringify(saved) !== JSON.stringify(weekly)) {
      state.weekly = weekly;
      save();
      onPlanUpdate?.();
    }
    render();
    if (message) {
      (result.querySelector(`[data-week-key="${key}"]`) || result.querySelector('h2')).focus();
      say(message);
    }
  }

  form.addEventListener('invalid', () => { form.querySelector('details').open = true; }, true);
  form.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(form);
    settings.availability = data.getAll('capacity').map(Number);
    settings.energyPreferences = data.getAll('weekdayEnergy');
    settings.subjectPriorities = data.getAll('subjectPriority').map((rank, i) => [subjects[i], rank]);
    form.querySelector('details').open = false;
    form.querySelector('button').textContent = 'Regenerate';
    update(generate(plan.pins, plan.excluded), 'Weekly plan generated');
  };

  result.onclick = event => {
    const button = event.target.closest('[data-week]');
    if (!button) return;
    const row = button.closest('li');
    const key = row.dataset.weekKey;
    const action = button.dataset.week;
    let pins = plan.pins.filter(pin => pin.key !== key);
    const excluded = plan.excluded.filter(k => k !== key);
    if (action === 'remove') excluded.push(key);
    if (action === 'move') pins.push({ key, date: row.querySelector('select').value });
    if (action === 'up' || action === 'down') {
      const date = row.closest('[data-week-day]').dataset.weekDay;
      const ordered = plan.assignments.filter(item => item.date === date);
      const index = ordered.findIndex(item => item.key === key);
      const other = index + (action === 'up' ? -1 : 1);
      [ordered[index], ordered[other]] = [ordered[other], ordered[index]];
      const keys = new Set(ordered.map(item => item.key));
      pins = [...ordered, ...pins.filter(pin => !keys.has(pin.key))];
    }
    const next = generate(pins, excluded);
    const conflict = next.conflicts.find(item => item.key === key);
    if (conflict) {
      row.querySelector('[role=alert]').textContent = reasons[conflict.reason];
      return;
    }
    update(next, 'Weekly plan updated', key);
  };
  if (generated) update(plan);
}
