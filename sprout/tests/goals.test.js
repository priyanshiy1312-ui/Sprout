import { describe, it, expect } from 'vitest';
import { setGoals, dailyProgress, weeklyProgress } from '../src/goals.js';

const today = '2027-01-01';

describe('study goals', () => {
  it('keeps old targets for past days', () => {
    const history = setGoals(setGoals([], '2026-12-31', { hours: 1, tasks: 5 }), today, { hours: 2, tasks: 5 });
    const rows = dailyProgress({ goalHistory: history, focusHistory: [{ date: today, elapsedSeconds: 1800 }] }, today);
    expect(rows.map(r => [r.done, r.target])).toEqual([[0.5, 2], [0, 1]]);
  });
  it('counts only completions from this week', () => {
    const state = {
      goalHistory: [{ from: today, tasks: 3 }],
      completionHistory: [{ at: '2026-12-29T12:00:00' }, { at: '2026-12-27T12:00:00' }],
    };
    expect(weeklyProgress(state, today)[0]).toMatchObject({ done: 1, target: 3 });
  });
});