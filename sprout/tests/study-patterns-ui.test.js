
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import html from '../index.html?raw';
import { localDateKey } from '../src/recurrence.js';

const NOW = new Date(2027, 0, 1, 20);

let listeners = [];

function cleanup() {
  for (const [target, spy] of listeners) {
    for (const args of spy.mock.calls) {
      target.removeEventListener(...args);
    }
    spy.mockRestore();
  }

  listeners = [];
  vi.clearAllTimers();
  document.body.replaceChildren();
}

async function mountApp(overrides = {}) {
  cleanup();
  vi.resetModules();

  const state = {
    set: {
      dys: 0,
      size: 16,
      hc: 0,
      rm: 1,
      calm: 0,
      theme: 'auto',
    },
    name: 'Sam',
    subs: ['Maths'],
    energy: 'okay',
    energyDate: localDateKey(NOW),
    tasks: [],
    hist: [],
    completionHistory: [],
    energyCheckins: [],
    occurrenceHistory: [],
    focusHistory: [],
    earnedBadges: [],
    demoMode: false,
    workload: {
      dismissed: {},
      snapshots: [],
    },
    ...overrides,
  };

  localStorage.setItem(
    'sprout.v1',
    JSON.stringify(state)
  );

  document.body.innerHTML = new DOMParser()
    .parseFromString(html, 'text/html')
    .body.innerHTML;

  window.location.hash = '#/insights';

  listeners = [window, document].map(target => [
    target,
    vi.spyOn(target, 'addEventListener'),
  ]);

  await import('../src/main.js');

  vi.advanceTimersByTime(50);
}

function section() {
  return document.querySelector(
    '[aria-labelledby="study-patterns-title"]'
  );
}

function sampleHistory() {
  return Array.from({ length: 10 }, (_, i) => {
    const date = new Date(
      2026, 11, 20 + Math.floor(i / 2), 10
    );

    return {
      id: String(i + 1),
      subject: 'Maths',
      at: date.toISOString(),
      hour: 10,
    };
  });
}

function focusSession(id, day, minutes) {
  const date = new Date(2026, 11, day, 10);

  return {
    id: String(id),
    sessionId: String(id),
    date: localDateKey(date),
    completedAt: date.toISOString(),
    durationMinutes: minutes,
    plannedMinutes: minutes,
    elapsedSeconds: minutes * 60,
    status: 'completed',
    mode: 'focus',
    subject: 'Maths',
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  localStorage.clear();

  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addListener() {},
    removeListener() {},
  }));

  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Personalized study patterns UI', () => {
  it('renders the section without study history', async () => {
    await mountApp();

    expect(section()).toBeTruthy();

    expect(section().textContent).toContain(
      'Personalized study patterns'
    );

    expect(section().textContent).toContain(
      'At least 10 completions across 5 different days'
    );

    expect(
      section().querySelectorAll('.sp-predictions li')
    ).toHaveLength(0);
  });

  it('renders personalized suggestions with enough history', async () => {
    await mountApp({
      completionHistory: sampleHistory(),
    });

    expect(section()).toBeTruthy();

    expect(section().textContent).toContain(
      'Suggested study time'
    );

    expect(section().textContent).toContain(
      'Try a study block in the morning.'
    );

    expect(section().textContent).toContain(
      '10 recorded completions across 5 days.'
    );
  });

  it('renders time and weekday charts', async () => {
    await mountApp({
      completionHistory: sampleHistory(),
    });

    expect(
      section().querySelectorAll('.sp-chart')
    ).toHaveLength(2);

    expect(
      section().querySelectorAll('.sp-chart-row')
    ).toHaveLength(11);

    expect(section().textContent).toContain('Morning');
    expect(section().textContent).toContain('Monday');
  });

  it('renders energy statistics', async () => {
    await mountApp({
      completionHistory: sampleHistory(),
      energyCheckins: [
        { k: '2026-12-20', e: 'okay' },
        { k: '2026-12-21', e: 'okay' },
        { k: '2026-12-22', e: 'okay' },
      ],
    });

    const cards = [
      ...section().querySelectorAll('.sp-energy'),
    ];

    expect(cards).toHaveLength(3);

    const okay = cards.find(card =>
      card.querySelector('strong')
        ?.textContent.trim() === 'Okay'
    );

    expect(okay).toBeTruthy();

    expect(
      okay.querySelector('.sp-energy-value')
        .textContent.trim()
    ).toBe('2.0');
  });

  it('renders focus duration suggestions', async () => {
    await mountApp({
      focusHistory: [
        focusSession(1, 20, 20),
        focusSession(2, 21, 25),
        focusSession(3, 22, 30),
      ],
    });

    expect(section().textContent).toContain(
      'Suggested focus duration'
    );

    expect(section().textContent).toContain(
      'Try a 25-minute focus session'
    );
  });

  it('does not display personalized predictions in demo mode', async () => {
    await mountApp({
      demoMode: true,
      completionHistory: sampleHistory(),
    });

    expect(section().textContent).toContain(
      'Personalized predictions are unavailable in demo mode.'
    );

    expect(
      section().querySelector('.sp-predictions')
    ).toBeNull();
  });

  it('renders exactly one section with weekly history', async () => {
    await mountApp({
      completionHistory: sampleHistory(),
      hist: [
        {
          k: '2026-12-20',
          d: 'Sun',
          e: 'Okay',
          n: 2,
          energyVerified: true,
        },
      ],
    });

    expect(
      document.querySelectorAll(
        '[aria-labelledby="study-patterns-title"]'
      )
    ).toHaveLength(1);

    expect(document.body.textContent).toContain(
      'Your highest recorded daily completion count'
    );
  });

  it('explains the limitations of predictions', async () => {
    await mountApp({
        completionHistory: sampleHistory(),
    });

    const text = section().textContent
        .replace(/\s+/g, ' ')
        .trim();

    expect(text).toContain(
        'not guaranteed productivity'
    );

    expect(text).toContain(
        'do not necessarily represent study start times'
    );
   });

  it('does not automatically modify user tasks', async () => {
    await mountApp({
      completionHistory: sampleHistory(),
      tasks: [
        {
          id: 101,
          t: 'Read chapter',
          s: 'Maths',
          m: 25,
          tiny: 'Open book',
          done: false,
        },
      ],
    });

    const saved = JSON.parse(
      localStorage.getItem('sprout.v1')
    );

    expect(saved.tasks).toHaveLength(1);
    expect(saved.tasks[0].done).toBe(false);
    expect(saved.tasks[0].t).toBe('Read chapter');
    expect(saved.tasks[0].m).toBe(25);
  });
});
