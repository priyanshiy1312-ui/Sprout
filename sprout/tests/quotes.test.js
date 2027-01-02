import { describe, expect, it } from 'vitest';
import { QUOTES, quoteForToday } from '../src/quotes.js';

describe('daily motivational quotes', () => {
  it('has supportive quotes for low, okay and great energy', () => {
    for (const energy of ['low', 'okay', 'great']) {
      expect(QUOTES[energy].length).toBeGreaterThan(0);
      expect(QUOTES[energy]).toContain(
        quoteForToday(energy, new Date(2026, 11, 30))
      );
    }
  });

  it('rotates the quote on the next day', () => {
    const today = quoteForToday('low', new Date(2026, 11, 30));
    const tomorrow = quoteForToday('low', new Date(2026, 11, 31));
    expect(tomorrow).not.toBe(today);
  });

  it('falls back to okay quotes for an unknown energy level', () => {
    expect(QUOTES.okay).toContain(
      quoteForToday('unknown', new Date(2026, 11, 30))
    );
  });
});