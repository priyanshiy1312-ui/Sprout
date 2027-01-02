import { goalOn, setGoals, dailyProgress, weeklyProgress } from './goals.js';

export function mountGoals(root, state, today, { displayDate, save, say }) {
  const goal = goalOn(state.goalHistory, today);
  const daily = dailyProgress(state, today);
  const weekly = weeklyProgress(state, today);
  const round = n => Math.round(n * 100) / 100;
  const row = (label, item, unit) => `<li style="margin-bottom:10px"><div>${label}: <b>${round(item.done)} / ${item.target} ${unit}</b>${item.done >= item.target ? ' ✓ Met' : ''}</div>
    <progress max="${item.target}" value="${Math.min(item.done, item.target)}" aria-label="${label} progress" style="width:100%"></progress></li>`;
  const history = (title, list, label, unit) => list.length < 2 ? '' :
    `<h3>${title}</h3><p class="mut">Met ${list.slice(1).filter(x => x.done >= x.target).length} of ${list.length - 1} earlier</p>
    <ul style="list-style:none;padding:0">${list.slice(1).map(x => row(label(x), x, unit)).join('')}</ul>`;

  const card = document.createElement('section');
  card.className = 'card';
  card.style.marginBottom = '24px';
  card.setAttribute('aria-labelledby', 'goals-title');
  card.innerHTML = `<h2 id="goals-title" style="font-size:1.25rem">Study goals</h2>
    <form novalidate>
      <label class="f" for="goal-hours">Daily study hours</label>
      <input id="goal-hours" type="number" min="0.25" max="24" step="0.25" value="${goal?.hours ?? ''}">
      <label class="f" for="goal-tasks">Weekly tasks to complete</label>
      <input id="goal-tasks" type="number" min="1" max="500" step="1" value="${goal?.tasks ?? ''}">
      <p class="mut">Leave a box empty for no goal. Hours come from the focus timer.</p>
      <button class="b" type="submit">Save goals</button>
    </form>
    <ul style="list-style:none;padding:0">
      ${goal?.hours ? row('Today', daily[0], 'hours') : ''}
      ${goal?.tasks ? row('This week', weekly[0], 'tasks') : ''}
    </ul>
    ${history('Past days', daily, x => displayDate(x.key), 'hours')}
    ${history('Past weeks', weekly, x => 'Week of ' + displayDate(x.key), 'tasks')}`;

  card.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const hours = card.querySelector('#goal-hours');
    const tasks = card.querySelector('#goal-tasks');
    const bad = [hours, tasks].find(input => input.validity.badInput ||
      (input.value && (+input.value < +input.min || +input.value > +input.max)));
    if (bad) { bad.focus(); say(`Enter a number from ${bad.min} to ${bad.max}`); return; }
    state.goalHistory = setGoals(state.goalHistory, today, {
      hours: +hours.value || null, tasks: Math.round(+tasks.value) || null,
    });
    save();
    card.remove();
    mountGoals(root, state, today, { displayDate, save, say });
    root.querySelector('#goal-hours').focus();
    say('Goals saved');
  });
  root.prepend(card);
}