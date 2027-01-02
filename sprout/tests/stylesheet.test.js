import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Vite only warns about broken CSS and still builds, so check it here.
const css = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

describe('style.css', () => {
  it('is read from disk', () => {
    expect(css.length).toBeGreaterThan(1000);
  });

  it('closes every block it opens', () => {
    let depth = 0;
    for (const [index, line] of code.split(/\r?\n/).entries()) {
      for (const ch of line) {
        if (ch === '{') depth += 1;
        if (ch === '}') depth -= 1;
        if (depth < 0) throw new Error(`Extra "}" on line ${index + 1}`);
      }
    }
    expect(depth).toBe(0);
  });

  it('has no leftover merge lines', () => {
    const leftovers = code.split(/\r?\n/).filter((line) =>
      /^(<<<<<<<|=======|>>>>>>>)/.test(line) || /^\s*[\w.-]+\/[\w./-]+\s*$/.test(line),
    );
    expect(leftovers).toEqual([]);
  });
});
