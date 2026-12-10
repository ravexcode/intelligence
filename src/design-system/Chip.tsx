import type { ComponentChildren } from "preact";
import { cx } from "@/design-system/cx";

export type ChipVariant = "hairline" | "signal" | "dark" | "glass";

export interface ChipProps {
  variant?: ChipVariant;
  /** Icono decorativo previo al texto (se oculta a lectores de pantalla). */
  icon?: ComponentChildren;
  title?: string;
  class?: string;
  children: ComponentChildren;
}

/** Chip en pastilla. `signal` marca el elemento activo. */
export function Chip({ variant = "hairline", icon, title, class: className, children }: ChipProps) {
  return (
    <span class={cx("ds-chip", `ds-chip--${variant}`, className)} title={title}>
      {icon && (
        <span class="ds-chip__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
