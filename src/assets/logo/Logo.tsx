/*
 * Marca inclinada oficial (brand/logo/intelligence-logo.svg del PR #12), con los
 * colores V3.2. El viewBox recorta el margen vacío del archivo original.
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

export const LOGO_VIEWBOX = "256 248.5 500 500";
export const LOGO_PRIMARY_POINTS = "505,305 755,305 642,481 564,481 435,692 257,692";
export const LOGO_SECONDARY_POINTS = "589,513 738,513 627,692 477,692";
/** Ancho del paralelogramo relativo al viewBox: espacio libre por lado. */
const CLEAR_SPACE_RATIO = 150 / 500;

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
      {framed && <rect x="256" y="248.5" width="500" height="500" style={{ fill: colors.bg }} />}
      <polygon points={LOGO_PRIMARY_POINTS} style={{ fill: colors.primary }} />
      <polygon points={LOGO_SECONDARY_POINTS} style={{ fill: colors.secondary }} />
    </svg>
  );
}
