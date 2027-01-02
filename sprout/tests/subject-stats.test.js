import { test } from 'vitest';
import assert from 'node:assert/strict';
import { weeklySubjectStats, formatStudyTime } from '../src/subject-stats.js';
import { newFocusTimer, recordFocusSession, sanitizeFocusHistory, sanitizeActiveTimer } from '../src/focus-timer.js';

const row = (date, subject, elapsedSeconds, status = 'completed') => ({ date, subject, elapsedSeconds, status });

test('totals the last 7 days and keeps unstudied subjects at zero', () => {
  const stats = weeklySubjectStats([
    row('2026-12-29', 'Maths', 600),
    row('2026-12-23', 'maths ', 300, 'interrupted'),
    row('2026-12-28', 'Biology', 120),
    row('2026-12-28', 'Biology', 999, 'cancelled'),
    row('2026-12-22', 'Biology', 999),
    row('2026-12-28', undefined, 60),
  ], ['Maths', 'History'], '2026-12-29');
  assert.deepEqual(stats.rows.map(r => [r.name, r.seconds]), [['Maths', 900], ['Biology', 120], ['History', 0]]);
  assert.equal(stats.unassigned, 60);
  assert.equal(stats.total, 1080);
  assert.equal(stats.daysStudied, 3);
  assert.deepEqual(stats.most, ['Maths']);
  assert.deepEqual(stats.least, ['History']);
});

test('has no most or least subject without study time', () => {
  const stats = weeklySubjectStats([], ['Maths'], '2026-12-29');
  assert.deepEqual([stats.most, stats.least, stats.total], [[], [], 0]);
});

test('subject survives recording and reloading', () => {
  const timer = { ...newFocusTimer(25), left: 1200, subject: 'Maths', taskId: 7 };
  assert.equal(sanitizeActiveTimer(timer).subject, 'Maths');
  assert.equal(sanitizeActiveTimer(timer).taskId, 7);
  const { history } = recordFocusSession([], timer, { status: 'interrupted' });
  assert.equal(sanitizeFocusHistory(history)[0].subject, 'Maths');
});

test('formats study time', () => {
  assert.equal(formatStudyTime(30), 'under 1 min');
  assert.equal(formatStudyTime(3900), '1 h 5 min');
});