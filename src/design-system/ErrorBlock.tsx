import type { ComponentChildren } from "preact";
import { Button } from "@/design-system/Button";
import { cx } from "@/design-system/cx";

export interface ErrorBlockProps {
  title: ComponentChildren;
  /** Mensaje propio y legible. Nunca el texto interno del servidor. */
  message: ComponentChildren;
  /** Identificador de la petición para soporte, mostrado en Mono. */
  requestId?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  headingLevel?: 2 | 3;
  class?: string;
}

/** Bloque de error de API: título, mensaje legible, referencia y reintento. */
export function ErrorBlock({
  title,
  message,
  requestId,
  onRetry,
  retryLabel = "Reintentar",
  retrying = false,
  headingLevel = 2,
  class: className,
}: ErrorBlockProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <div class={cx("ds-error", className)} role="alert">
      <span class="ds-error__mark" aria-hidden="true" />
      <div class="ds-error__body">
        <Heading class="ds-error__title">{title}</Heading>
        <p class="ds-error__message">{message}</p>
        {requestId && (
          <p class="ds-error__ref">
            Referencia: <code class="ds-mono">{requestId}</code>
          </p>
        )}
        {onRetry && (
          <div class="ds-error__action">
            <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
              {retryLabel}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
