import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { loadState, STORAGE_KEY } from '../src/storage.js';

const $ = selector => document.querySelector(selector);
const state = () => JSON.parse(localStorage.getItem(STORAGE_KEY));
const form = action => $('form[data-a="' + action + '"]');
const submit = f => f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
function go(route) {
  history.replaceState(null, '', '#/' + route);
  window.dispatchEvent(new Event('hashchange'));
}
function addSingle(title, subject = '') {
  const f = form('single');
  f.elements.t.value = title;
  f.elements.s.value = subject;
  submit(f);
}

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 25, 10));
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('scrollTo', vi.fn());
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ energy: 'great', subs: ['Maths'] }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function (value = '') {
    if (!this.open) return;
    this.open = false;
    this.returnValue = value;
    this.dispatchEvent(new Event('close'));
  };
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  history.replaceState(null, '', '#/plan');
  // main registers delegated listeners at import time. Remove only those on teardown.
  const listeners = [window, document].map(target => [target, vi.spyOn(target, 'addEventListener')]);
  await import('../src/main.js');
  vi.advanceTimersByTime(1);
  return () => {
    for (const [target, spy] of listeners) {
      for (const args of spy.mock.calls) target.removeEventListener(...args);
      spy.mockRestore();
    }
  };
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  localStorage.clear();
});

it('warns before adding a single duplicate and lets the user cancel or add anyway', () => {
  go('plan');
  addSingle('Integrals', 'Maths');
  expect(state().tasks).toHaveLength(1);
  addSingle('  integrals  ', ' maths ');
  expect($('#dup-dialog').open).toBe(true);
  expect($('#dup-desc').textContent).toMatch(/integrals/i);
  expect($('#dup-desc').textContent).toMatch(/maths/i);
  expect(state().tasks).toHaveLength(1);
  $('[data-a="dup-cancel"]').click();
  expect($('#dup-dialog').open).toBe(false);
  expect(state().tasks).toHaveLength(1);
  expect(form('single').elements.t.value).toBe('  integrals  ');
  submit(form('single'));
  $('#dup-confirm').click();
  expect(state().tasks.map(task => task.t)).toEqual(['Integrals', 'integrals']);
});

it('does not warn when the title matches in a different subject', () => {
  go('plan');
  addSingle('Integrals', 'Maths');
  addSingle('Integrals', 'Physics');
  expect($('#dup-dialog').open).toBe(false);
  expect(state().tasks).toHaveLength(2);
});

it('warns for duplicates against existing tasks and within a bulk submission', () => {
  go('plan');
  addSingle('Integrals', 'Maths');
  $('#bk').value = 'Maths: Integrals\nMaths: Vectors\nMaths: Vectors';
  submit(form('bulk'));
  expect($('#dup-dialog').open).toBe(true);
  expect($('#dup-desc').textContent).toContain('Integrals');
  expect($('#dup-desc').textContent).toContain('Vectors');
  expect(state().tasks).toHaveLength(1);
  $('[data-a="dup-cancel"]').click();
  expect(state().tasks).toHaveLength(1);
  submit(form('bulk'));
  $('#dup-confirm').click();
  expect(state().tasks.map(task => task.t)).toEqual(['Integrals', 'Integrals', 'Vectors', 'Vectors']);
});

it('warns on quick add while preserving the input on cancel', () => {
  go('plan');
  addSingle('Read chapter');
  go('today');
  $('#nt').value = '  read   chapter ';
  submit(form('add'));
  expect($('#dup-dialog').open).toBe(true);
  expect(state().tasks).toHaveLength(1);
  $('[data-a="dup-cancel"]').click();
  expect($('#nt').value).toBe('  read   chapter ');
  submit(form('add'));
  $('#dup-confirm').click();
  expect(state().tasks).toHaveLength(2);
});

it('warns when an edit creates a duplicate but allows saving it intentionally', () => {
  go('plan');
  addSingle('First', 'Maths');
  addSingle('Second', 'Maths');
  const secondId = state().tasks[1].id;
  $('#ed' + secondId).click();
  form('save').elements.t.value = 'first';
  form('save').elements.s.value = 'maths';
  submit(form('save'));
  expect($('#dup-dialog').open).toBe(true);
  expect(state().tasks[1].t).toBe('Second');
  $('[data-a="dup-cancel"]').click();
  expect(state().tasks[1].t).toBe('Second');
  submit(form('save'));
  $('#dup-confirm').click();
  expect(state().tasks.map(task => task.t)).toEqual(['First', 'first']);

  $('#ed' + secondId).click();
  form('save').elements.m.value = '40';
  submit(form('save'));
  expect($('#dup-dialog').open).toBe(false);
  expect(state().tasks[1].m).toBe(40);
});

it('warns before saving duplicate tasks from an AI study plan', async () => {
  go('plan');
  addSingle('Solve 3 integration problems', 'Maths');
  $('#ai-planner').open = true;
  $('#ai-goals').value = 'Revise integration and practice exam questions';
  $('#ai-goals').dispatchEvent(new Event('input', { bubbles: true }));
  $('#ai-hours').value = '1.5';
  $('#ai-hours').dispatchEvent(new Event('input', { bubbles: true }));
  submit(form('ai-generate'));
  await Promise.resolve();
  await vi.advanceTimersByTimeAsync(100);
  const draft = $('#ai-draft');
  const firstTitle = draft.querySelector('input[data-ai-edit="t"][data-i="0"]');
  firstTitle.value = 'Solve 3 integration problems';
  firstTitle.dispatchEvent(new Event('input', { bubbles: true }));
  const included = draft.querySelectorAll('input[data-ai-edit="included"]');
  for (let i = 1; i < included.length; i += 1) {
    included[i].checked = false;
    included[i].dispatchEvent(new Event('change', { bubbles: true }));
  }
  $('#ai-save-btn').click();
  expect($('#dup-dialog').open).toBe(true);
  expect(state().tasks).toHaveLength(1);
  $('[data-a="dup-cancel"]').click();
  expect($('#ai-draft')).toBeTruthy();
  $('#ai-save-btn').click();
  $('#dup-confirm').click();
  expect(state().tasks).toHaveLength(2);
  expect(loadState(localStorage, { tasks: [] }).tasks).toHaveLength(2);
});
