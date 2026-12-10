import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Se lee el archivo real: vitest no procesa CSS y `?raw` llega vacío.
const tokensCss = readFileSync(resolve(process.cwd(), "src/design-system/tokens.css"), "utf8");

/** Lee un token hexadecimal real de tokens.css. */
function token(name: string): string {
  const match = tokensCss.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!match?.[1]) throw new Error(`Token --${name} no encontrado o no es hexadecimal`);
  return match[1];
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminancia relativa WCAG 2.x. */
export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Ratio de contraste WCAG entre dos colores. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe("contrastRatio", () => {
  it("calcula los extremos conocidos", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });
});

describe("Contraste AA de tokens V3.2", () => {
  const backgrounds = ["bg-0", "bg-1", "panel-base"];
  const texts = ["ink", "ink-2", "ink-3", "accent-text"];

  for (const bg of backgrounds) {
    for (const fg of texts) {
      it(`--${fg} sobre --${bg} ≥ 4.5:1`, () => {
        expect(contrastRatio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it("estado de atención (Crimson 200) sobre fondos oscuros ≥ 4.5:1", () => {
    for (const bg of backgrounds) expect(contrastRatio(token("crimson-200"), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it("Paper sobre el botón Signal Red ≥ 3:1 (texto grande o negrita ≥ 14px)", () => {
    expect(contrastRatio(token("ink"), token("accent"))).toBeGreaterThanOrEqual(3);
  });

  it("Signal Red no se usa como texto pequeño sobre Void (< 4.5:1)", () => {
    expect(contrastRatio(token("accent"), token("bg-0"))).toBeLessThan(4.5);
  });

  it("anillo de foco Signal Red sobre Void ≥ 3:1 (no textual)", () => {
    expect(contrastRatio(token("accent"), token("bg-0"))).toBeGreaterThanOrEqual(3);
  });

  it("nunca negro puro como fondo", () => {
    expect(token("bg-0").toLowerCase()).not.toBe("#000000");
  });
});
