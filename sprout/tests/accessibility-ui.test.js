import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';

const $ = selector => document.querySelector(selector);
const focused = () => document.activeElement;

const tasks = [1, 2, 3].map(id => ({
  id, t: 'Task ' + id, s: 'Maths', tiny: 'One step', m: 25, done: false,
}));
const saved = { name: 'Alex', subs: ['Maths'], energy: 'okay', tasks };

let listeners = [];
function cleanup() {
  for (const [target, spy] of listeners) {
    for (const args of spy.mock.calls) target.removeEventListener(...args);
    spy.mockRestore();
  }
  listeners = [];
  vi.clearAllTimers();
  document.body.replaceChildren();
}

async function mount(route, state = saved) {
  cleanup();
  vi.resetModules();
  localStorage.setItem('sprout.v1', JSON.stringify(state));
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  history.replaceState(null, '', route);
  listeners = [window, document].map(target => [target, vi.spyOn(target, 'addEventListener')]);
  await import('../src/main.js');
  await vi.advanceTimersByTimeAsync(401);
}

const go = route => {
  history.replaceState(null, '', route);
  window.dispatchEvent(new Event('hashchange'));
};
const submit = form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const key = (target, name, init = {}) => target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, ...init }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-29T10:00:00'));
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function (value = '') {
    if (!this.open) return;
    this.open = false;
    this.returnValue = value;
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('moves focus to main content from the skip link without changing the page', async () => {
  await mount('#/plan');
  $('.skip').scrollIntoView = vi.fn();
  $('#main').scrollIntoView = vi.fn();

  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  $('.skip').dispatchEvent(click);

  expect(click.defaultPrevented).toBe(true);
  expect(location.hash).toBe('#/plan');
  expect(focused()).toBe($('#main'));
  expect($('h1').textContent).toBe('My tasks');
});

it('names each page in the document title and on the main landmark', async () => {
  await mount('#/plan');
  expect(document.title).toBe('My tasks – Sprout');
  expect($('#main').getAttribute('aria-label')).toBe('My tasks');

  go('#/today');
  expect(document.title).toBe('Today – Sprout');

  go('#/focus');
  expect(document.title).toBe('Focus timer – Sprout');
  expect($('#main h1').textContent).toBe('Focus timer');

  go('#/onboard');
  expect(document.title).toBe('Set up, step 1 of 3 – Sprout');
});

it('keeps focus on a nearby control after deleting, moving or cancelling', async () => {
  await mount('#/plan');

  $('#x2').click();
  expect(focused()).toBe($('#ed3'));

  $('#x3').click();
  expect(focused()).toBe($('#ed1'));

  $('#x1').click();
  expect(focused()).toBe($('#tasks-title'));

  await mount('#/plan');
  $('#u2').click();
  expect(focused()).toBe($('#n2'));

  $('#ed3').click();
  $('[data-a="cx"]').click();
  expect(focused()).toBe($('#ed3'));

  $('#clear-all').focus();
  $('#clear-all').click();
  expect(focused()).toBe($('#clear-all'));
  expect($('#clear-all').textContent).toMatch(/again/);
});

it('shows linked errors for empty task forms and clears them on input', async () => {
  await mount('#/today');
  submit($('form[data-a="add"]'));
  expect($('#nt-error').textContent).toBe('Enter a task name.');
  expect($('#nt').getAttribute('aria-invalid')).toBe('true');
  expect($('#nt').getAttribute('aria-describedby')).toBe('nt-error');
  expect(focused()).toBe($('#nt'));

  $('#nt').value = 'R';
  $('#nt').dispatchEvent(new Event('input', { bubbles: true }));
  expect($('#nt-error').textContent).toBe('');
  expect($('#nt').hasAttribute('aria-invalid')).toBe(false);

  go('#/plan');
  submit($('form[data-a="bulk"]'));
  expect($('#bk-error').textContent).toMatch(/at least one task/);
  expect($('#bk').getAttribute('aria-describedby')).toBe('bk-hint bk-error');
  expect(focused()).toBe($('#bk'));

  $('#single-title').value = '  ';
  submit($('form.single-task'));
  expect($('#new-error').textContent).toBe('Enter a task name.');
  expect($('#single-title').getAttribute('aria-describedby')).toBe('new-error');
});

it('uses arrow keys and a single Tab stop for study time options', async () => {
  await mount('#/onboard', { ...saved, time: 'Morning', _ob: 2 });
  const radio = time => $('#time-' + time);
  expect([...document.querySelectorAll('[role=radio]')].map(r => r.tabIndex)).toEqual([0, -1, -1]);

  radio('Morning').focus();
  key(radio('Morning'), 'ArrowRight');
  expect(focused()).toBe(radio('Afternoon'));
  expect(radio('Afternoon').getAttribute('aria-checked')).toBe('true');
  expect(radio('Afternoon').tabIndex).toBe(0);
  expect(radio('Morning').tabIndex).toBe(-1);

  key(radio('Afternoon'), 'ArrowLeft');
  key(radio('Morning'), 'ArrowLeft');
  expect(focused()).toBe(radio('Evening'));
  expect(radio('Evening').hasAttribute('aria-pressed')).toBe(false);
  expect($('.prog').getAttribute('aria-label')).toBe('Setup progress');
});

it('keeps focus on onboarding subjects and shows the current energy level', async () => {
  await mount('#/onboard', { ...saved, _ob: 1 });
  $('#sub-Physics').focus();
  $('#sub-Physics').click();
  expect(focused()).toBe($('#sub-Physics'));
  expect($('#sub-Physics').getAttribute('aria-pressed')).toBe('true');

  go('#/checkin');
  const pressed = [...document.querySelectorAll('.eb')].map(b => b.getAttribute('aria-pressed'));
  expect(pressed).toEqual(['false', 'true', 'false']);
  expect($('.eb[aria-pressed=true]').textContent).toContain('Current');
});

it('keeps the hidden header out of reach and Escape inside timer settings', async () => {
  await mount('#/focus');
  expect($('#hd').hasAttribute('inert')).toBe(true);

  $('#timer-settings').open = true;
  key($('#pm-focus'), 'Escape');
  expect(location.hash).toBe('#/focus');

  $('#pomo-reset').focus();
  $('#pomo-reset').click();
  expect(focused()).toBe($('#pomo-reset'));

  key(document.body, 'Escape');
  expect(location.hash).toBe('#/today');
  window.dispatchEvent(new Event('hashchange'));
  expect($('#hd').hasAttribute('inert')).toBe(false);
});

it('announces timer completion once, through the shared live region', async () => {
  await mount('#/focus');
  expect($('#fm').hasAttribute('aria-live')).toBe(false);
  expect($('#fm').hasAttribute('role')).toBe(false);
  expect(document.querySelectorAll('#main [aria-live]:not([aria-live=off])')).toHaveLength(0);
});

it('manages focus inside the accessibility dialog and restores it on Escape', async () => {
  await mount('#/focus');
  const trigger = $('#main [data-a="ap"]');
  expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
  expect($('#nav [data-a="ap"]').getAttribute('aria-haspopup')).toBe('dialog');
  expect(trigger.querySelector('[aria-hidden="true"]')?.textContent).toBe('♿');

  trigger.focus();
  trigger.click();
  const dialog = $('#ap');
  const first = dialog.querySelector('input[data-set="dys"]');
  const last = dialog.querySelector('[data-a="apr"]');
  expect(dialog.open).toBe(true);
  expect(focused()).toBe(first);

  last.focus();
  key(last, 'Tab');
  expect(focused()).toBe(first);
  key(first, 'Tab', { shiftKey: true });
  expect(focused()).toBe(last);

  key(last, 'Escape');
  expect(dialog.open).toBe(false);
  expect(location.hash).toBe('#/focus');
  expect(focused()).toBe(trigger);
});

it('manages focus and Escape in the duplicate task dialog', async () => {
  await mount('#/plan');
  const dialog = $('#dup-dialog');
  const openDuplicate = () => {
    $('#single-title').value = 'Task 1';
    $('form.single-task input[name="s"]').value = 'Maths';
    const trigger = $('form.single-task button[type="submit"]');
    trigger.focus();
    submit($('form.single-task'));
    return trigger;
  };

  const cancel = $('[data-a="dup-cancel"]');
  let trigger = openDuplicate();
  expect(dialog.open).toBe(true);
  expect(focused()).toBe(cancel);

  $('#dup-confirm').focus();
  key($('#dup-confirm'), 'Tab');
  expect(focused()).toBe(cancel);
  key(cancel, 'Escape');
  expect(dialog.open).toBe(false);
  expect(focused()).toBe(trigger);
  expect(JSON.parse(localStorage.getItem('sprout.v1')).tasks).toHaveLength(3);

  trigger = openDuplicate();
  $('#dup-confirm').click();
  expect(dialog.open).toBe(false);
  expect(JSON.parse(localStorage.getItem('sprout.v1')).tasks).toHaveLength(4);
  expect(focused()).toBe($('#single-title'));
});

it('labels the undo action with the completed task', async () => {
  await mount('#/today');
  const checkbox = $('#c1');
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  expect($('#undo-toast [data-a="undo-tog"]').getAttribute('aria-label'))
    .toBe('Undo completing Task 1');
});
