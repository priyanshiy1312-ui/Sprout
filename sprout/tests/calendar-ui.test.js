import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';

const $ = selector => document.querySelector(selector);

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

async function mountCalendarApp(state) {
  cleanup();
  vi.setSystemTime(new Date('2026-12-30T10:00:00'));
  vi.resetModules();
  localStorage.setItem('sprout.v1', JSON.stringify(state));
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  history.replaceState(null, '', '#/calendar');
  listeners = [window, document].map(target => [target, vi.spyOn(target, 'addEventListener')]);
  await import('../src/main.js');
  await vi.advanceTimersByTimeAsync(401);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-30T10:00:00'));
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('renders monthly and weekly calendar views, navigates across months/years, toggles completion, and escapes user text', async () => {
  await mountCalendarApp({
    name: 'Sam',
    subs: ['Maths', 'Biology'],
    energy: 'okay',
    energyDate: '2026-12-30',
    tasks: [
      { id: 1, t: 'Overdue lab', s: 'Physics', m: 30, priority: 'high', deadline: '2026-12-28', done: false },
      { id: 2, t: 'Today <script>quiz</script>', s: 'Maths', m: 25, priority: 'medium', deadline: '2026-12-30', done: false },
      { id: 3, t: 'New year essay', s: 'English', m: 45, priority: 'low', deadline: '2027-01-01', done: false },
      { id: 4, t: 'Unscheduled notes', s: 'History', m: 20, done: false },
    ],
  });

  // Route, title, and nav active state.
  expect(document.title).toBe('Calendar – Sprout');
  expect($('#nav [aria-current="page"]').textContent).toBe('Calendar');
  expect($('#cal-period-label').textContent).toBe('December 2026');

  // Summary reflects overdue, due today, upcoming, and undated tasks.
  const summaryText = $('.cal-summary').textContent;
  expect(summaryText).toContain('1 overdue');
  expect(summaryText).toContain('1 due today');
  expect(summaryText).toContain('1 upcoming');
  expect(summaryText).toContain('1 undated');

  // Today cell is highlighted with aria-current="date".
  expect($('[data-cal-select="2026-12-30"]').getAttribute('aria-current')).toBe('date');

  // User text is rendered literally without executing HTML.
  expect($('.cal-details').textContent).toContain('Today <script>quiz</script>');
  expect($('.cal-details script')).toBeNull();

  // Undated tasks section lists task without a date.
  expect($('.cal-undated').textContent).toContain('Unscheduled notes');

  // Selecting an overdue date updates the details panel.
  $('[data-cal-select="2026-12-28"]').click();
  expect($('.cal-details').textContent).toContain('Overdue lab');
  expect($('.cal-details').textContent).toContain('Overdue');

  // Toggling task completion in the calendar persists to localStorage.
  const checkbox = $('.cal-details [data-cal-toggle="1"]');
  expect(checkbox).toBeTruthy();
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  const saved = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(saved.tasks.find(t => t.id === 1).done).toBe(true);

  // Switch to weekly view and verify 7 day cards.
  $('[data-cal-view="week"]').click();
  expect($('[data-cal-view="week"]').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelectorAll('.cal-week-day')).toHaveLength(7);
  expect($('#cal-period-label').textContent).toContain('28 Dec 2026');
  expect($('#cal-period-label').textContent).toContain('3 Jan 2027');

  // Switch back to month view and navigate into January 2027, then back to Today.
  $('[data-cal-view="month"]').click();
  $('[data-cal-nav="1"]').click();
  expect($('#cal-period-label').textContent).toBe('January 2027');
  expect($('[data-cal-select="2027-01-01"]').textContent).toContain('New year essay');

  $('[data-cal-today]').click();
  expect($('#cal-period-label').textContent).toBe('December 2026');
  expect($('[data-cal-select="2026-12-30"]').getAttribute('aria-pressed')).toBe('true');
});
