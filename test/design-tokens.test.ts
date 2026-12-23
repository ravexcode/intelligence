import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'node:fs';

/** WCAG 2.x contrast of the design tokens in src/styles/global.css (DESIGN.md). */

const css = readFileSync('src/styles/global.css', 'utf8');
const root = css.slice(css.indexOf(':root {'), css.indexOf('\n}', css.indexOf(':root {')));
const tokens = new Map<string, string>();
for (const [, name, value] of root.matchAll(/--([\w-]+):\s*([^;]+);/g)) tokens.set(name, value.trim());

type Rgba = [number, number, number, number];

function resolve(name: string): string {
  const value = tokens.get(name);
  if (value === undefined) throw new Error(`Missing token --${name}`);
  const alias = /^var\(--([\w-]+)\)$/.exec(value);
  return alias ? resolve(alias[1]) : value;
}

function parse(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4])];
  throw new Error(`Unsupported colour ${value}`);
}

/** Alpha-composites the foreground over an opaque background. */
function over([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
}

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(fg: string, bg: string): number {
  const back = parse(resolve(bg));
  const front = over(parse(resolve(fg)), back);
  const [hi, lo] = [luminance(front), luminance(back)].sort((a, b) => b - a);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

const surfaces = ['bg', 'surface', 'surface-2', 'surface-3'];
const text = ['text', 'text-muted', 'text-dim', 'success', 'warning', 'danger'];

/** Text pairs need 4.5:1 (WCAG 1.4.3). */
const textPairs: [string, string][] = [
  ...text.flatMap((fg) => surfaces.map((bg): [string, string] => [fg, bg])),
  ['on-accent', 'accent'],
  ['on-accent', 'accent-hover'],
  ['on-inverse', 'inverse'],
];

/** Focus ring, brand mark and selected states need 3:1 against what is behind them (WCAG 1.4.11). */
const uiPairs: [string, string][] = [
  ['focus', 'bg'],
  ['focus', 'surface'],
  ['focus', 'surface-2'],
  ['accent', 'bg'],
  ['accent', 'surface'],
];

/** Pairs DESIGN.md prescribes that do not reach AA. Kept visible so a fix shows up as a failing test. */
const knownGaps: { fg: string; bg: string; min: number; why: string }[] = [
  { fg: 'focus', bg: 'surface-3', min: 3, why: 'red ring on a hovered/selected #1d1d1d row' },
  { fg: 'line-strong', bg: 'surface-2', min: 3, why: '#515151 input boundary on #101010 field' },
  { fg: 'line-strong', bg: 'bg', min: 3, why: '#515151 input boundary on the canvas' },
  { fg: 'text-faint', bg: 'bg', min: 4.5, why: '45% ink, disabled text only (exempt from 1.4.3)' },
];

describe('design tokens', () => {
  it.each(textPairs)('%s on %s reaches 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(uiPairs)('%s against %s reaches 3:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });

  it.each(knownGaps)('known gap: $fg on $bg ($why)', ({ fg, bg, min }) => {
    expect(contrast(fg, bg)).toBeLessThan(min);
  });

  it('keeps the DESIGN.md palette', () => {
    expect(resolve('bg')).toBe('#010101');
    expect(resolve('surface')).toBe('#0d0d0d');
    expect(resolve('surface-2')).toBe('#101010');
    expect(resolve('surface-3')).toBe('#1d1d1d');
    expect(resolve('line')).toBe('#1d1d1d');
    expect(resolve('line-strong')).toBe('#515151');
    expect(resolve('accent')).toBe('#ca1212');
    expect(resolve('accent-hover')).toBe('#da2020');
    expect(resolve('text')).toBe('#fafafa');
  });

  it('prints the ratio table', () => {
    const rows = [...textPairs, ...uiPairs, ...knownGaps.map(({ fg, bg }): [string, string] => [fg, bg])].map(
      ([fg, bg]) => `${fg.padEnd(12)} on ${bg.padEnd(12)} ${contrast(fg, bg).toFixed(2)}`,
    );
    console.log(rows.join('\n'));
    expect(rows.length).toBeGreaterThan(0);
  });
});

/** Every styled source file, minus the WebGL shader and third-party marks. */
const sources = (readdirSync('src', { recursive: true }) as string[])
  .filter((file) => /\.(css|astro|tsx)$/.test(file))
  .map((file) => `src/${file}`)
  .filter((file) => !file.endsWith('BlackHole.tsx') && !file.endsWith('auth-providers.tsx'));

describe('design system rules', () => {
  it('has no blur, glass or decorative gradients', () => {
    expect(sources.length).toBeGreaterThan(50);
    const offenders = sources.filter((file) => {
      const text = readFileSync(file, 'utf8');
      // The only gradient allowed is the hard-stop select chevron in global.css.
      const gradients = (text.match(/(linear|radial|conic)-gradient/g) ?? []).length;
      const allowed = file === 'src/styles/global.css' ? 2 : 0;
      return /backdrop-filter|filter:\s*blur|background-clip:\s*text|\bglass\b/.test(text) || gradients > allowed;
    });
    expect(offenders).toEqual([]);
  });

  it('keeps colours in tokens', () => {
    const offenders = sources
      .filter((file) => file !== 'src/styles/global.css')
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .map((line, index) => ({ line, index }))
          .filter(({ line }) => /#[0-9a-f]{3,8}\b(?![-\w])|rgba?\(/i.test(line) && !/theme-color/.test(line) && !/^\s*(\/\*|\*|\/\/)/.test(line))
          .map(({ index }) => `${file}:${index + 1}`),
      );
    expect(offenders).toEqual([]);
  });
});
