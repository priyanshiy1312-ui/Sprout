
import { describe, it, expect } from 'vitest';

import {
  analyzeStudyPatterns,
  normalizeHistory,
  getStudyPeriod,
} from '../src/study-patterns.js';

import { localDateKey } from '../src/recurrence.js';

const now = new Date(2027, 0, 1, 20);

function completion(id, day, hour = 10) {
  return {
    id: String(id),
    subject: 'Maths',
    at: new Date(2026, 11, day, hour).toISOString(),
    hour,
  };
}

function sampleHistory() {
  return Array.from({ length: 10 }, (_, i) =>
    completion(i + 1, 20 + Math.floor(i / 2), 10)
  );
}

describe('Study pattern normalization', () => {
  it('handles empty history', () => {
    expect(normalizeHistory([], now)).toEqual([]);
  });

  it('handles malformed history', () => {
    expect(normalizeHistory(null, now)).toEqual([]);
  });

  it('ignores invalid completion records', () => {
    const history = [
      null,
      {},
      { id: '1', at: 'invalid-date' },
      { id: '', at: now.toISOString() },
    ];

    expect(normalizeHistory(history, now)).toEqual([]);
  });

  it('ignores future completions', () => {
    const history = [{
      id: 'future',
      at: new Date(2027, 0, 2, 10).toISOString(),
      hour: 10,
    }];

    expect(normalizeHistory(history, now)).toEqual([]);
  });

  it('ignores completions outside the 28-day window', () => {
    expect(
      normalizeHistory([completion(1, 1)], now)
    ).toEqual([]);
  });

  it('includes the first day of the history window', () => {
    expect(
      normalizeHistory([completion(1, 5)], now)
    ).toHaveLength(1);
  });

  it('deduplicates completion IDs', () => {
    const entry = completion(1, 20);

    expect(
      normalizeHistory([entry, entry], now)
    ).toHaveLength(1);
  });

  it('retains the latest duplicate completion', () => {
    const result = normalizeHistory([
      completion(1, 20),
      completion(1, 21),
    ], now);

    expect(result).toHaveLength(1);
    expect(result[0].at).toBe(completion(1, 21).at);
  });

  it('preserves distinct recurring occurrences', () => {
    const history = [
      completion('1:2026-12-20', 20),
      completion('1:2026-12-21', 21),
    ];

    expect(normalizeHistory(history, now)).toHaveLength(2);
  });
});

describe('Study periods', () => {
  it('classifies all four time periods', () => {
    expect(getStudyPeriod(3)).toBe('Early morning');
    expect(getStudyPeriod(9)).toBe('Morning');
    expect(getStudyPeriod(14)).toBe('Afternoon');
    expect(getStudyPeriod(20)).toBe('Evening');
  });

  it('handles period boundaries correctly', () => {
    expect(getStudyPeriod(0)).toBe('Early morning');
    expect(getStudyPeriod(5)).toBe('Early morning');
    expect(getStudyPeriod(6)).toBe('Morning');
    expect(getStudyPeriod(11)).toBe('Morning');
    expect(getStudyPeriod(12)).toBe('Afternoon');
    expect(getStudyPeriod(17)).toBe('Afternoon');
    expect(getStudyPeriod(18)).toBe('Evening');
    expect(getStudyPeriod(23)).toBe('Evening');
  });

  it('rejects invalid hours', () => {
    for (const hour of [-1, 24, null, undefined, '10', 2.5]) {
      expect(getStudyPeriod(hour)).toBeNull();
    }
  });
});

describe('Personalized study predictions', () => {
  it('does not predict from empty history', () => {
    const result = analyzeStudyPatterns({ now });

    expect(result.sufficientHistory).toBe(false);
    expect(result.bestPeriod).toBeNull();
    expect(result.bestWeekday).toBeNull();
    expect(result.predictions).toEqual([]);
  });

  it('does not predict from insufficient history', () => {
    const result = analyzeStudyPatterns({
      completionHistory: [completion(1, 20)],
      now,
    });

    expect(result.sufficientHistory).toBe(false);
    expect(result.predictions).toEqual([]);
  });

  it('requires activity across multiple days', () => {
    const history = Array.from({ length: 15 }, (_, i) =>
      completion(i, 20)
    );

    const result = analyzeStudyPatterns({
      completionHistory: history,
      now,
    });

    expect(result.sufficientHistory).toBe(false);
    expect(result.bestPeriod).toBeNull();
  });

  it('identifies a consistent morning pattern', () => {
    const result = analyzeStudyPatterns({
      completionHistory: sampleHistory(),
      now,
    });

    expect(result.sufficientHistory).toBe(true);
    expect(result.totalCompletions).toBe(10);
    expect(result.activeDays).toBe(5);
    expect(result.bestPeriod.label).toBe('Morning');
    expect(result.bestPeriod.count).toBe(10);

    expect(
      result.predictions.some(item => item.type === 'time')
    ).toBe(true);
  });

  it('does not select a winner when periods are tied', () => {
    const history = sampleHistory().map((entry, i) => ({
      ...entry,
      hour: i % 2 === 0 ? 10 : 15,
      at: new Date(
        2026, 11, 20 + Math.floor(i / 2),
        i % 2 === 0 ? 10 : 15
      ).toISOString(),
    }));

    const result = analyzeStudyPatterns({
      completionHistory: history,
      now,
    });

    expect(result.bestPeriod).toBeNull();
  });

  it('does not infer a time pattern from missing hours', () => {
    const history = sampleHistory().map(entry => ({
      ...entry,
      hour: null,
    }));

    const result = analyzeStudyPatterns({
      completionHistory: history,
      now,
    });

    expect(result.totalCompletions).toBe(10);
    expect(result.timedCompletions).toBe(0);
    expect(result.bestPeriod).toBeNull();
  });

  it('identifies a repeated weekday pattern', () => {
    const history = [
      completion(1, 7),
      completion(2, 7),
      completion(3, 14),
      completion(4, 14),
      completion(5, 21),
      completion(6, 21),
      completion(7, 22),
      completion(8, 23),
      completion(9, 24),
      completion(10, 25),
    ];

    const result = analyzeStudyPatterns({
      completionHistory: history,
      now,
    });

    expect(result.bestWeekday.label).toBe('Monday');
    expect(result.bestWeekday.count).toBe(6);
  });

  it('does not generate personalized predictions in demo mode', () => {
    const result = analyzeStudyPatterns({
      completionHistory: sampleHistory(),
      demoMode: true,
      now,
    });

    expect(result.demoMode).toBe(true);
    expect(result.totalCompletions).toBe(0);
    expect(result.predictions).toEqual([]);
  });

  it('does not mutate completion history', () => {
    const history = sampleHistory();
    const original = structuredClone(history);

    analyzeStudyPatterns({
      completionHistory: history,
      now,
    });

    expect(history).toEqual(original);
  });
});

describe('Energy pattern analysis', () => {
  it('requires at least three check-in days per energy level', () => {
    const result = analyzeStudyPatterns({
      energyCheckins: [
        { k: '2026-12-20', e: 'low' },
        { k: '2026-12-21', e: 'low' },
      ],
      now,
    });

    const low = result.energy.find(row => row.level === 'low');

    expect(low.days).toBe(2);
    expect(low.average).toBeNull();
  });

  it('calculates recorded completions per energy check-in day', () => {
    const result = analyzeStudyPatterns({
      completionHistory: [
        completion(1, 20),
        completion(2, 20),
        completion(3, 21),
      ],
      energyCheckins: [
        { k: '2026-12-20', e: 'low' },
        { k: '2026-12-21', e: 'low' },
        { k: '2026-12-22', e: 'low' },
      ],
      now,
    });

    const low = result.energy.find(row => row.level === 'low');

    expect(low.days).toBe(3);
    expect(low.completed).toBe(3);
    expect(low.average).toBe(1);
  });

  it('excludes the current unfinished day', () => {
    const result = analyzeStudyPatterns({
      energyCheckins: [
        { k: localDateKey(now), e: 'great' },
      ],
      now,
    });

    const great = result.energy.find(row => row.level === 'great');

    expect(great.days).toBe(0);
  });
});

describe('Focus session patterns', () => {
  function session(id, day, minutes, status = 'completed') {
    return {
      id: String(id),
      mode: 'focus',
      status,
      date: `2026-12-${day}`,
      completedAt: new Date(2026, 11, day, 10).toISOString(),
      durationMinutes: minutes,
    };
  }

  it('calculates average completed focus duration', () => {
    const result = analyzeStudyPatterns({
      focusHistory: [
        session(1, 20, 20),
        session(2, 21, 25),
        session(3, 22, 30),
      ],
      now,
    });

    expect(result.focus.sessions).toBe(3);
    expect(result.focus.minutes).toBe(75);
    expect(result.focus.averageMinutes).toBe(25);

    expect(
      result.predictions.some(item => item.type === 'focus')
    ).toBe(true);
  });

  it('excludes interrupted and cancelled sessions', () => {
    const result = analyzeStudyPatterns({
      focusHistory: [
        session(1, 20, 25),
        session(2, 21, 10, 'interrupted'),
        session(3, 22, 5, 'cancelled'),
      ],
      now,
    });

    expect(result.focus.sessions).toBe(1);
    expect(result.focus.minutes).toBe(25);
    expect(result.focus.averageMinutes).toBeNull();
  });

  it('deduplicates focus sessions', () => {
    const entry = session(1, 20, 25);

    const result = analyzeStudyPatterns({
      focusHistory: [entry, entry],
      now,
    });

    expect(result.focus.sessions).toBe(1);
    expect(result.focus.minutes).toBe(25);
  });

  it('excludes focus and energy data in demo mode', () => {
    const result = analyzeStudyPatterns({
      focusHistory: [
        session(1, 20, 25),
        session(2, 21, 25),
        session(3, 22, 25),
      ],
      energyCheckins: [
        { k: '2026-12-20', e: 'great' },
        { k: '2026-12-21', e: 'great' },
        { k: '2026-12-22', e: 'great' },
      ],
      demoMode: true,
      now,
    });

    expect(result.focus.sessions).toBe(0);
    expect(result.energy.every(row => row.days === 0)).toBe(true);
    expect(result.predictions).toEqual([]);
  });
});

describe('Demo data isolation', () => {
  const now = new Date(2027, 0, 1, 20);

  function session(id, day, demoMode = false) {
    return {
      id,
      sessionId: id,
      completedAt: new Date(2026, 11, day, 10).toISOString(),
      date: `2026-12-${day}`,
      durationMinutes: 25,
      status: 'completed',
      mode: 'focus',
      demoMode,
    };
  }

  it('excludes demo focus sessions from personal history', () => {
    const result = analyzeStudyPatterns({
      now,
      focusHistory: [
        session('demo-1', 20, true),
        session('demo-2', 21, true),
        session('demo-3', 22, true),
      ],
    });

    expect(result.focus.sessions).toBe(0);
    expect(result.focus.minutes).toBe(0);
    expect(result.focus.averageMinutes).toBeNull();
    expect(result.predictions).toHaveLength(0);
  });

  it('preserves genuine sessions alongside demo sessions', () => {
    const result = analyzeStudyPatterns({
      now,
      focusHistory: [
        session('real-1', 20),
        session('real-2', 21),
        session('real-3', 22),
        session('demo-1', 23, true),
      ],
    });

    expect(result.focus.sessions).toBe(3);
    expect(result.focus.minutes).toBe(75);
    expect(result.focus.averageMinutes).toBe(25);
    expect(
      result.predictions.some(item => item.type === 'focus')
    ).toBe(true);
  });

  it('rejects noncanonical focus timestamps', () => {
    const invalid = {
      ...session('invalid-1', 20),
      completedAt: '2026-12-20',
    };

    const result = analyzeStudyPatterns({
      now,
      focusHistory: [invalid],
    });

    expect(result.focus.sessions).toBe(0);
  });
});