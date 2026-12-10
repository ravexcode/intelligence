import { cx } from "@/design-system/cx";

export type SkeletonShape = "line" | "block" | "row";

export interface SkeletonProps {
  shape?: SkeletonShape;
  /** Número de repeticiones (líneas o filas). */
  count?: number;
  /** Ancho CSS (p. ej. "60%" o "12rem"). Reserva el tamaño final para evitar saltos. */
  width?: string;
  /** Alto CSS para `block`. */
  height?: string;
  class?: string;
}

/**
 * Marcador de carga puramente visual (aria-hidden). El contenedor de la vista
 * lleva `aria-busy="true"` y el texto de estado.
 */
export function Skeleton({ shape = "line", count = 1, width, height, class: className }: SkeletonProps) {
  const style = { width, height };
  return (
    <div class={cx("ds-skeleton-group", className)} aria-hidden="true">
      {Array.from({ length: count }, (_, i) =>
        shape === "row" ? (
          <div key={i} class="ds-skeleton-row">
            <span class="ds-skeleton ds-skeleton--line" style={{ width: "40%" }} />
            <span class="ds-skeleton ds-skeleton--line" style={{ width: "16%" }} />
            <span class="ds-skeleton ds-skeleton--line" style={{ width: "12%" }} />
          </div>
        ) : (
          <span key={i} class={cx("ds-skeleton", `ds-skeleton--${shape}`)} style={style} />
        ),
      )}
    </div>
  );
}
