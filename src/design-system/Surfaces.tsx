import type { ComponentChildren, HTMLAttributes, JSX } from "preact";
import { cx } from "@/design-system/cx";

type Tag = "div" | "section" | "article" | "aside" | "header" | "footer";

interface SurfaceProps extends Omit<HTMLAttributes<HTMLElement>, "as" | "class"> {
  as?: Tag;
  class?: string;
  /** Relleno interior: ninguno, compacto (16px) o estándar (24px). */
  padding?: "none" | "sm" | "md";
  children?: ComponentChildren;
}

function Surface({ as = "div", class: className, padding = "md", children, base, ...rest }: SurfaceProps & { base: string }) {
  const El = as as unknown as (p: HTMLAttributes<HTMLElement>) => JSX.Element;
  return (
    <El {...rest} class={cx(base, `ds-pad--${padding}`, className)}>
      {children}
    </El>
  );
}

/** Panel de vidrio (liquid glass, radio 18px). No anidar vidrio dentro de vidrio. */
export function GlassPanel(props: SurfaceProps) {
  return <Surface {...props} base="ds-glass" />;
}

/** Panel elevado sólido sobre el fondo (radio 12px). */
export function Panel(props: SurfaceProps) {
  return <Surface {...props} base="ds-panel" />;
}

/** Tarjeta: contenedor compacto con borde hairline. */
export function Card(props: SurfaceProps) {
  return <Surface {...props} base="ds-card" />;
}

export interface DividerProps {
  orientation?: "horizontal" | "vertical";
  class?: string;
}

/** Divisor hairline. Decorativo salvo que se marque vertical en barras de herramientas. */
export function Divider({ orientation = "horizontal", class: className }: DividerProps) {
  return (
    <hr
      class={cx("ds-divider", orientation === "vertical" && "ds-divider--vertical", className)}
      aria-orientation={orientation === "vertical" ? "vertical" : undefined}
    />
  );
}
