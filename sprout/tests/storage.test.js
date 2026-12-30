import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage, getSafeStorage, loadState, saveState, STORAGE_KEY } from '../src/storage.js';

const defaults = {
  set: { theme: 'auto', size: 16 },
  energy: null, tasks: [],
};

describe('localStorage persistence', () => {
  beforeEach(() => localStorage.clear());

  it('persists tasks, check-in and settings across loads', () => {
    const state = { set: { theme: 'dark', size: 20 },
      energy: 'low', tasks: [{ id: 7, t: 'Study', done: true }] };
    expect(saveState(localStorage, state)).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual(state);
    expect(loadState(localStorage, defaults)).toEqual(state);
  });

  it('uses missing defaults and deep-merges settings for old saved data', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ energy: 'okay', set: { theme: 'dark' } }));
    expect(loadState(localStorage, defaults)).toEqual({
      energy: 'okay', tasks: [], set: { theme: 'dark', size: 16 },
    });
  });

  it('recovers from corrupt or structurally invalid saved data', () => {
    localStorage.setItem(STORAGE_KEY, '{');
    expect(loadState(localStorage, defaults)).toEqual(defaults);
    localStorage.setItem(STORAGE_KEY, 'null');
    expect(loadState(localStorage, defaults)).toEqual(defaults);
    localStorage.setItem(STORAGE_KEY, '[]');
    expect(loadState(localStorage, defaults)).toEqual(defaults);
  });

  it('handles unavailable storage without throwing', () => {
    const broken = {
      getItem: vi.fn(() => { throw new Error('blocked'); }),
      setItem: vi.fn(() => { throw new Error('quota exceeded'); }),
    };
    expect(loadState(broken, defaults)).toEqual(defaults);
    expect(saveState(broken, defaults)).toBe(false);
  });
});

it('restores valid optional planning data and sanitizes only invalid fields and order', () => {
  const storage = localStorage;
  const state = { ...defaults, tasks: [
    { id: 1, priority: 'high', deadline: '2028-02-29', extra: 'keep' },
    { id: 2, priority: 'bad', deadline: '2027-02-29' },
    { id: 3, done: true },
  ], recommendationOrder: ['3', '1', '1', 'stale', {}, '2'] };
  try {
    expect(saveState(storage, state)).toBe(true);
    const loaded = loadState(storage, defaults);
    expect(loaded.recommendationOrder).toEqual(['3', '1', '2']);
    expect(loaded.tasks).toEqual([state.tasks[0],
      { id: 2, priority: 'medium', deadline: null }, state.tasks[2]]);
    saveState(storage, { ...loaded, recommendationOrder: null });
    expect(loadState(storage, defaults).recommendationOrder).toBeNull();
  } finally {
    storage.removeItem(STORAGE_KEY);
  }
});

describe('safe storage fallback', () => {
  it('falls back to in-memory storage when localStorage throws SecurityError', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
    try {
      const safe = getSafeStorage();
      expect(saveState(safe, { energy: 'great' })).toBe(true);
      expect(loadState(safe, { energy: 'okay' })).toEqual({ energy: 'great', set: {} });
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
    }
  });

  it('returns false from saveState on QuotaExceededError without throwing', () => {
    const quotaStorage = {
      setItem() {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    expect(saveState(quotaStorage, { energy: 'low' })).toBe(false);
  });

  it('createMemoryStorage supports getItem, setItem, removeItem, and clear', () => {
    const mem = createMemoryStorage();
    expect(mem.getItem('missing')).toBeNull();
    mem.setItem('k', 'v');
    expect(mem.getItem('k')).toBe('v');
    mem.removeItem('k');
    expect(mem.getItem('k')).toBeNull();
    mem.setItem('a', '1');
    mem.clear();
    expect(mem.getItem('a')).toBeNull();
  });
});

it('persists and sanitizes custom Pomodoro settings and focus session history', () => {
  const storage = localStorage;
  const pomodoroDefaults = {
    ...defaults,
    pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakInterval: 4, customized: false, sound: false },
    focusHistory: [],
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      pomodoro: { focusMinutes: 45, shortBreakMinutes: 10, longBreakMinutes: 999, longBreakInterval: 3, customized: true, sound: true },
      focusHistory: [
        { id: '1', completedAt: '2026-12-26T09:00:00.000Z', date: '2026-12-26', durationMinutes: 45, mode: 'focus', energy: 'great' },
        { id: 'bad', completedAt: 'invalid', date: '2026-12-26', durationMinutes: 25, mode: 'focus' },
      ],
    }));
    const loaded = loadState(storage, pomodoroDefaults);
    expect(loaded.pomodoro).toEqual({
      focusMinutes: 45,
      shortBreakMinutes: 10,
      longBreakMinutes: 60,
      longBreakInterval: 3,
      customized: true,
      sound: true,
    });
    expect(loaded.focusHistory).toHaveLength(1);
    expect(loaded.focusHistory[0]).toMatchObject({ id: '1', durationMinutes: 45, mode: 'focus', energy: 'great', status: 'completed' });
  } finally {
    storage.removeItem(STORAGE_KEY);
  }
});

describe('safe storage fallback', () => {
  it('falls back to in-memory storage when localStorage throws SecurityError', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
    try {
      const safe = getSafeStorage();
      expect(saveState(safe, { energy: 'great' })).toBe(true);
      expect(loadState(safe, { energy: 'okay' })).toEqual({ energy: 'great', set: {} });
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
    }
  });

  it('returns false from saveState on QuotaExceededError without throwing', () => {
    const quotaStorage = {
      setItem() {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    expect(saveState(quotaStorage, { energy: 'low' })).toBe(false);
  });

  it('createMemoryStorage supports getItem, setItem, removeItem, and clear', () => {
    const mem = createMemoryStorage();
    expect(mem.getItem('missing')).toBeNull();
    mem.setItem('k', 'v');
    expect(mem.getItem('k')).toBe('v');
    mem.removeItem('k');
    expect(mem.getItem('k')).toBeNull();
    mem.setItem('a', '1');
    mem.clear();
    expect(mem.getItem('a')).toBeNull();
  });
});

it('persists valid activeTimer and discards corrupted activeTimer state', () => {
  const storage = localStorage;
  const timerDefaults = { ...defaults, activeTimer: null };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      activeTimer: { on: true, mode: 'focus', total: 1500, left: 600, run: true, endsAt: 1798279200000, sessionId: 's-9' },
    }));
    expect(loadState(storage, timerDefaults).activeTimer).toMatchObject({
      on: true, mode: 'focus', total: 1500, left: 600, run: true, sessionId: 's-9',
    });

    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      activeTimer: { on: true, mode: 'focus', total: 1500, left: -10, run: true },
    }));
    expect(loadState(storage, timerDefaults).activeTimer).toBeNull();
  } finally {
    storage.removeItem(STORAGE_KEY);
  }
});

describe('safe storage fallback', () => {
  it('falls back to in-memory storage when localStorage throws SecurityError', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
    try {
      const safe = getSafeStorage();
      expect(saveState(safe, { energy: 'great' })).toBe(true);
      expect(loadState(safe, { energy: 'okay' })).toEqual({ energy: 'great', set: {} });
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
    }
  });

  it('returns false from saveState on QuotaExceededError without throwing', () => {
    const quotaStorage = {
      setItem() {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    expect(saveState(quotaStorage, { energy: 'low' })).toBe(false);
  });

  it('createMemoryStorage supports getItem, setItem, removeItem, and clear', () => {
    const mem = createMemoryStorage();
    expect(mem.getItem('missing')).toBeNull();
    mem.setItem('k', 'v');
    expect(mem.getItem('k')).toBe('v');
    mem.removeItem('k');
    expect(mem.getItem('k')).toBeNull();
    mem.setItem('a', '1');
    mem.clear();
    expect(mem.getItem('a')).toBeNull();
  });
});
