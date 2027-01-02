import { afterEach, describe, expect, it, vi } from 'vitest';
import { newFocusTimer, recordFocusSession, summarizeFocusHistory } from '../src/focus-timer.js';
import { validateRequirements } from '../src/ai-planner.js';
import { lastSevenDays, weeklySubjectStats } from '../src/subject-stats.js';
import { currentStudyStreak, longestStudyStreak } from '../src/achievements.js';

const originalTz = process.env.TZ;

function setTz(timeZone) {
  process.env.TZ = timeZone;
}

afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
  vi.useRealTimers();
});

describe('local timezone date handling', () => {
  it('records a focus session on the local date when no valid dateKey is given', () => {
    setTz('America/Los_Angeles');
    const now = new Date('2026-12-30T04:00:00.000Z'); // 2026-12-29 20:00 local
    const timer = { ...newFocusTimer(25), left: 0 };
    const result = recordFocusSession([], timer, { now, dateKey: 'invalid' });
    expect(result.entry.date).toBe('2026-12-29');
    expect(summarizeFocusHistory(result.history, '2026-12-29').todaySessions).toBe(1);
  });

  it('uses the local date for the AI planner fallback today', () => {
    setTz('Asia/Kolkata');
    vi.useFakeTimers({ now: new Date('2026-12-29T20:00:00.000Z') }); // 2026-12-30 01:30 local
    const result = validateRequirements({
      goals: 'Exam prep',
      availableHours: 2,
      subjects: [{ name: 'Maths' }],
    }, 'invalid');
    expect(result.error).toBeNull();
    expect(result.value.today).toBe('2026-12-30');
  });

  it('keeps the last seven study days correct across year, leap-day, and month transitions', () => {
    expect(lastSevenDays('2027-01-02')).toEqual([
      '2027-01-02', '2027-01-01', '2026-12-31', '2026-12-30',
      '2026-12-29', '2026-12-28', '2026-12-27',
    ]);
    expect(lastSevenDays('2028-03-01')).toEqual([
      '2028-03-01', '2028-02-29', '2028-02-28', '2028-02-27',
      '2028-02-26', '2028-02-25', '2028-02-24',
    ]);
  });

  it('counts streaks across year and DST boundaries using local study days', () => {
    setTz('America/Los_Angeles');
    const completion = (id, localDay, hour = 12) =>
      ({ id: String(id), subject: 'Maths', at: new Date(2026, 11, localDay, hour).toISOString() });
    const yearHistory = [
      completion('1', 30, 23),
      completion('2', 31, 23),
      completion('3', 32, 0), // 2027-01-01 local through Date normalization
    ];
    expect(longestStudyStreak(yearHistory)).toBe(3);
    expect(currentStudyStreak(yearHistory, new Date(2027, 0, 1, 0, 10))).toBe(3);

    const dstHistory = [7, 8, 9].map((day, i) => ({
      id: String(i),
      subject: 'Maths',
      at: new Date(2026, 2, day, 12).toISOString(),
    }));
    expect(longestStudyStreak(dstHistory)).toBe(3);
    expect(currentStudyStreak(dstHistory, new Date(2026, 2, 9, 18))).toBe(3);
  });

  it('includes sessions dated on the local day in weekly subject stats', () => {
    setTz('Asia/Kolkata');
    const stats = weeklySubjectStats([
      { date: '2026-12-30', subject: 'Maths', elapsedSeconds: 600, status: 'completed' },
    ], ['Maths'], '2026-12-30');
    expect(stats.total).toBe(600);
    expect(stats.daysStudied).toBe(1);
  });
});
