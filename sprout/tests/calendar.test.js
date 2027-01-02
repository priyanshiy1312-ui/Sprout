import { describe, expect, it } from 'vitest';
import {
  addDays,
  classifyDayEvents,
  collectCalendarEvents,
  monthRange,
  shiftPeriod,
  weekRange,
} from '../src/calendar.js';

describe('calendar date ranges and navigation', () => {
  it('computes Monday-Sunday week ranges across month and year boundaries', () => {
    const range = weekRange('2026-12-30');
    expect(range.start).toBe('2026-12-28');
    expect(range.end).toBe('2027-01-03');
    expect(range.days).toHaveLength(7);
    expect(range.days.map(d => d.date)).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
      '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
  });

  it('builds aligned month grids including leap years and out-of-month flags', () => {
    const feb = monthRange('2028-02-15');
    expect(feb.firstDay).toBe('2028-02-01');
    expect(feb.lastDay).toBe('2028-02-29');
    expect(feb.days.length % 7).toBe(0);
    expect(feb.days.filter(d => d.inMonth)).toHaveLength(29);
    expect(feb.days[0].inMonth).toBe(false); // 2028-01-31 (Monday)
    expect(feb.days[0].date).toBe('2028-01-31');
    expect(feb.days[feb.days.length - 1].date).toBe('2028-03-05');
  });

  it('shifts weeks and months safely with day clamping and year rollover', () => {
    expect(shiftPeriod('2026-12-30', 'week', 1)).toBe('2027-01-06');
    expect(shiftPeriod('2026-12-30', 'week', -1)).toBe('2026-12-23');
    expect(shiftPeriod('2026-12-15', 'month', 1)).toBe('2027-01-15');
    expect(shiftPeriod('2027-01-15', 'month', -1)).toBe('2026-12-15');
    expect(shiftPeriod('2027-01-31', 'month', 1)).toBe('2027-02-28');
    expect(shiftPeriod('2028-01-31', 'month', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('collectCalendarEvents', () => {
  const today = '2026-12-30';
  const start = '2026-12-28';
  const end = '2027-01-05';

  it('handles empty schedules cleanly', () => {
    const result = collectCalendarEvents([], { start, end, today });
    expect(result.byDate.size).toBe(0);
    expect(result.unscheduled).toEqual([]);
    expect(result.summary).toEqual({
      total: 0, overdue: 0, dueToday: 0, upcoming: 0, completed: 0, unscheduled: 0,
    });
  });

  it('classifies overdue, due-today, upcoming, scheduled, done, and undated tasks without mutation', () => {
    const tasks = [
      { id: 1, t: 'Late essay', s: 'English', m: 40, priority: 'high', deadline: '2026-12-28', done: false },
      { id: 2, t: 'Lab quiz', s: 'Physics', m: 25, priority: 'medium', deadline: '2026-12-30', done: false },
      { id: 3, t: 'Chem sheet', s: 'Chemistry', m: 30, priority: 'low', deadline: '2027-01-01', done: false },
      { id: 4, t: 'History plan', s: 'History', m: 35, priority: 'medium', deadline: '2027-01-04', done: false },
      { id: 5, t: 'Finished notes', s: 'Bio', m: 20, priority: 'low', deadline: '2026-12-29', done: true },
      { id: 6, t: 'Someday reading', s: 'CS', m: 25, done: false },
    ];
    const snapshot = structuredClone(tasks);

    const { byDate, unscheduled, summary } = collectCalendarEvents(tasks, { start, end, today });

    expect(tasks).toEqual(snapshot);
    expect(byDate.get('2026-12-28')[0].status).toBe('overdue');
    expect(byDate.get('2026-12-30')[0].status).toBe('due-today');
    expect(byDate.get('2027-01-01')[0].status).toBe('upcoming');
    expect(byDate.get('2027-01-04')[0].status).toBe('scheduled');
    expect(byDate.get('2026-12-29')[0].status).toBe('done');
    expect(unscheduled.map(item => item.title)).toEqual(['Someday reading']);
    expect(summary).toEqual({
      total: 5, overdue: 1, dueToday: 1, upcoming: 1, completed: 1, unscheduled: 1,
    });
  });

  it('projects recurring occurrences and merges completed history without duplicates', () => {
    const tasks = [
      {
        id: 10, t: 'Flashcards', s: 'Biology', m: 15, done: false,
        recurrence: { frequency: 'daily', start: '2026-12-30' },
        scheduledFor: '2026-12-30',
      },
    ];
    const occurrenceHistory = [
      { key: '10:2026-12-29', taskId: 10, scheduledFor: '2026-12-29', completedOn: '2026-12-29', title: 'Flashcards', subject: 'Biology' },
    ];

    const { byDate } = collectCalendarEvents(tasks, { start: '2026-12-28', end: '2027-01-02', today, occurrenceHistory });
    expect(byDate.get('2026-12-29')).toHaveLength(1);
    expect(byDate.get('2026-12-29')[0].status).toBe('done');
    expect(byDate.get('2026-12-30')[0].projected).toBe(false);
    expect(byDate.get('2026-12-31')[0].projected).toBe(true);
    expect(byDate.get('2027-01-01')[0].projected).toBe(true);
    expect(byDate.get('2027-01-02')[0].projected).toBe(true);
  });

  it('sorts multiple events on the same day by status, priority, and title', () => {
    const tasks = [
      { id: 1, t: 'Z low', s: 'Art', m: 10, priority: 'low', deadline: today, done: false },
      { id: 2, t: 'A high', s: 'Maths', m: 20, priority: 'high', deadline: today, done: false },
      { id: 3, t: 'Done task', s: 'CS', m: 15, priority: 'high', deadline: today, done: true },
    ];
    const { byDate } = collectCalendarEvents(tasks, { start, end, today });
    const list = byDate.get(today);
    expect(list.map(e => e.title)).toEqual(['A high', 'Z low', 'Done task']);

    const counts = classifyDayEvents(list);
    expect(counts).toEqual({
      total: 3, overdue: 0, dueToday: 2, upcoming: 0, scheduled: 0, done: 1, totalMinutes: 45,
    });
  });

  it('includes weekly plan assignments without duplicating deadline dates', () => {
    const tasks = [
      { id: 20, t: 'Assigned study', s: 'Maths', m: 30, done: false },
      { id: 21, t: 'Deadline task', s: 'Physics', m: 25, deadline: '2026-12-31', done: false },
    ];
    const weeklyAssignments = [
      { key: 'task:20', date: '2026-12-31' },
      { key: 'task:21', date: '2026-12-31' },
    ];
    const { byDate, unscheduled } = collectCalendarEvents(tasks, {
      start, end, today, weeklyAssignments,
    });
    expect(unscheduled).toEqual([]);
    expect(byDate.get('2026-12-31')).toHaveLength(2);
    expect(byDate.get('2026-12-31').find(e => e.taskId === 20).kind).toBe('planned');
    expect(byDate.get('2026-12-31').find(e => e.taskId === 21).kind).toBe('deadline');
  });
});
