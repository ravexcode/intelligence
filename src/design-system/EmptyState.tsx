import type { ComponentChildren } from "preact";
import { Logo } from "@/assets/logo/Logo";
import { cx } from "@/design-system/cx";

export interface EmptyStateProps {
  /** Una frase directa: qué falta y por qué importa. */
  message: ComponentChildren;
  /** Encabezado opcional (h2 por defecto). */
  title?: ComponentChildren;
  headingLevel?: 2 | 3;
  /** Acción para salir del vacío (normalmente un Button). */
  action?: ComponentChildren;
  class?: string;
}

/** Estado vacío: logo en marca, una frase y la acción para salir del vacío. */
export function EmptyState({ message, title, headingLevel = 2, action, class: className }: EmptyStateProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <div class={cx("ds-empty", className)}>
      <Logo mode="graphite" size={48} decorative />
      {title && <Heading class="ds-empty__title">{title}</Heading>}
      <p class="ds-empty__message">{message}</p>
      {action && <div class="ds-empty__action">{action}</div>}
    </div>
  );
}
