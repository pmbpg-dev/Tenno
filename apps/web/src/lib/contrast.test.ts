import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

/** Reads the real design tokens, so a future palette change that breaks accessibility fails the tests. */
function tokens(block: string): Record<string, string> {
  const css = readFileSync(join(__dirname, '../app/globals.css'), 'utf8');
  const start = css.indexOf(block);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
}

const light = tokens(':root {');
const dark = tokens('.dark {');

// [text token, surface token]: the pairs the interface actually puts text on
const PAIRS: [string, string][] = [
  ['foreground', 'background'], ['foreground', 'card'], ['muted-foreground', 'background'], ['muted-foreground', 'card'],
  ['muted-foreground', 'muted'], ['primary-foreground', 'primary'], ['destructive', 'background'], ['destructive', 'card'],
];

describe('design tokens meet WCAG AA (4.5:1) in both themes', () => {
  for (const [name, set] of [['light', light], ['dark', dark]] as const) {
    for (const [fg, bg] of PAIRS) {
      it(`${name}: ${fg} on ${bg}`, () => {
        expect(Boolean(set[fg] && set[bg])).toBe(true); // both tokens exist
        expect(contrastRatio(set[fg], set[bg]) >= 4.5).toBe(true);
      });
    }
  }
  it('the spec palette is in place', () => {
    expect(light.background).toBe('#FAFAF8');
    expect(dark.background).toBe('#0A0A0A');
    expect(dark.border).toBe('#262626');
  });
});
