import { expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { STORAGE_KEY } from '../src/storage.js';

function seedTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    name: 'Test',
    subs: ['Maths', 'Biology'],
    time: 'Morning',
    energy: 'great',
    tasks: [
      { id: 1, s: 'Maths', t: 'Algebra worksheet', m: 25, tiny: 'Do 2 problems', done: false, priority: 'high' },
      { id: 2, s: 'Maths', t: 'Calculus quiz prep', m: 30, tiny: 'Review formulas', done: true, priority: 'medium' },
      { id: 3, s: 'Biology', t: 'Cell division notes', m: 20, tiny: 'Read summary', done: false, priority: 'low' },
      { id: 4, s: 'Biology', t: 'Algebra in genetics', m: 15, tiny: 'Skim examples', done: true, priority: 'medium' },
    ],
  }));
}

function visibleTaskTitles() {
  return [...document.querySelectorAll('#main ul.tl > li [data-summary] b')].map(el => el.textContent.trim());
}

it('searches, filters by subject and completion, combines filters, and clears them in My tasks', async () => {
  localStorage.clear();
  seedTasks();
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
  window.location.hash = '#/plan';
  await import('../src/main.js');
  await new Promise(resolve => setTimeout(resolve, 20));

  expect(visibleTaskTitles()).toEqual([
    'Algebra worksheet',
    'Calculus quiz prep',
    'Cell division notes',
    'Algebra in genetics',
  ]);

  // 1. Search by title
  const search = document.querySelector('#task-search');
  search.value = 'algebra';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  expect(visibleTaskTitles()).toEqual(['Algebra worksheet', 'Algebra in genetics']);

  // 2. Combine with subject filter
  const subjectSelect = document.querySelector('select[data-task-filter="subject"]');
  subjectSelect.value = 'Biology';
  subjectSelect.dispatchEvent(new Event('change', { bubbles: true }));
  expect(visibleTaskTitles()).toEqual(['Algebra in genetics']);

  // 3. Combine with completion status filter (pending -> 0 matches, completed -> 1 match)
  const pendingRadio = document.querySelector('input[data-task-filter="status"][value="pending"]');
  pendingRadio.checked = true;
  pendingRadio.dispatchEvent(new Event('change', { bubbles: true }));
  expect(visibleTaskTitles()).toEqual([]);
  expect(document.querySelector('#main').textContent).toContain('Showing 0 of 4 tasks');

  const completedRadio = document.querySelector('input[data-task-filter="status"][value="completed"]');
  completedRadio.checked = true;
  completedRadio.dispatchEvent(new Event('change', { bubbles: true }));
  expect(visibleTaskTitles()).toEqual(['Algebra in genetics']);

  // 4. Clear filters restores the complete task list
  const clearBtn = document.querySelector('button[data-a="clear-task-filters"]');
  expect(clearBtn).toBeTruthy();
  clearBtn.click();
  expect(visibleTaskTitles()).toEqual([
    'Algebra worksheet',
    'Calculus quiz prep',
    'Cell division notes',
    'Algebra in genetics',
  ]);
  expect(document.querySelector('#main').textContent).toContain('Showing 4 of 4 tasks');
});
