/*
 * TODO(brand): reemplazar por SVG oficial.
 * Placeholder geométrico de la marca inclinada: pieza principal + paralelogramo.
 * Geometría compartida con logo.svg y public/favicon.svg.
 */
import { cx } from "@/design-system/cx";

export type LogoMode = "graphite" | "crimson" | "paper";

/** Tamaño mínimo en pantalla según V3.2. */
export const LOGO_MIN_SIZE = 48;

/** Colores por modo (tokens V3.2). */
const MODES: Record<LogoMode, { bg: string; primary: string; secondary: string }> = {
  graphite: { bg: "var(--bg-0)", primary: "var(--accent)", secondary: "var(--crimson-200)" },
  crimson: { bg: "var(--accent)", primary: "var(--ink)", secondary: "var(--crimson-200)" },
  paper: { bg: "var(--paper-50)", primary: "var(--accent)", secondary: "var(--crimson-400)" },
};

/** Geometría en un viewBox de 48×48. El paralelogramo mide 12 de ancho. */
export const LOGO_VIEWBOX = "0 0 48 48";
export const LOGO_PRIMARY_PATH = "M8 44 L22 4 L32 4 L18 44 Z";
export const LOGO_SECONDARY_PATH = "M24 44 L29 30 L40 30 L35 44 Z";
/** Ancho del paralelogramo relativo al viewBox: espacio libre por lado. */
const CLEAR_SPACE_RATIO = 11 / 48;

export interface LogoProps {
  mode?: LogoMode;
  /** Lado en px. Se fuerza un mínimo de 48. */
  size?: number;
  /** Pinta el fondo del modo detrás de la marca. */
  framed?: boolean;
  /** Añade el espacio libre mínimo (ancho del paralelogramo) alrededor. */
  clearSpace?: boolean;
  /** Oculta el logo a lectores de pantalla (cuando acompaña a texto). */
  decorative?: boolean;
  /** Nombre accesible si no es decorativo. */
  title?: string;
  class?: string;
}

export function Logo({
  mode = "graphite",
  size = LOGO_MIN_SIZE,
  framed = false,
  clearSpace = false,
  decorative = false,
  title = "Intelligence by Ravexcode",
  class: className,
}: LogoProps) {
  const px = Math.max(LOGO_MIN_SIZE, size);
  const colors = MODES[mode];
  const margin = clearSpace ? `${Math.round(px * CLEAR_SPACE_RATIO)}px` : undefined;
  return (
    <svg
      class={cx("ds-logo", `ds-logo--${mode}`, className)}
      viewBox={LOGO_VIEWBOX}
      width={px}
      height={px}
      style={{ margin, flex: "none" }}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? "true" : undefined}
      aria-label={decorative ? undefined : title}
      focusable="false"
      data-mode={mode}
    >
      {framed && <rect width="48" height="48" style={{ fill: colors.bg }} />}
      <path d={LOGO_PRIMARY_PATH} style={{ fill: colors.primary }} />
      <path d={LOGO_SECONDARY_PATH} style={{ fill: colors.secondary }} />
    </svg>
  );
}
