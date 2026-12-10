import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentChildren } from "preact";
import { cx } from "@/design-system/cx";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  /** Ocupa todo el ancho disponible. */
  block?: boolean;
  class?: string;
  children?: ComponentChildren;
}

type NativeButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "size" | "disabled" | "class" | "loading">;
type NativeAnchorProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "size" | "disabled" | "class" | "loading">;

export type ButtonProps =
  | (CommonProps & NativeButtonProps & { href?: undefined })
  | (CommonProps & NativeAnchorProps & { href: string });

/**
 * Botón en pastilla. Primary solo una vez por vista.
 * Con `href` se renderiza como enlace `<a>`; deshabilitado o cargando, el enlace pierde su destino.
 */
export function Button(props: ButtonProps) {
  const { variant = "secondary", size = "md", loading = false, disabled = false, block = false, children, ...rest } = props;
  const className = cx(
    "ds-button",
    `ds-button--${variant}`,
    `ds-button--${size}`,
    block && "ds-button--block",
    loading && "ds-button--loading",
    props.class,
  );
  const content = (
    <>
      {loading && <span class="ds-button__spinner" aria-hidden="true" />}
      <span class="ds-button__label">{children}</span>
    </>
  );

  if (typeof props.href === "string") {
    const { href, class: _c, ...anchorRest } = rest as NativeAnchorProps & { href: string; class?: string };
    const inert = disabled || loading;
    return (
      <a
        {...anchorRest}
        class={className}
        href={inert ? undefined : href}
        role={inert ? "link" : undefined}
        aria-disabled={inert ? "true" : undefined}
        aria-busy={loading ? "true" : undefined}
        tabIndex={inert ? 0 : anchorRest.tabIndex}
        onClick={inert ? (e) => e.preventDefault() : anchorRest.onClick}
      >
        {content}
      </a>
    );
  }

  const { type = "button", class: _c, ...buttonRest } = rest as NativeButtonProps & { class?: string };
  return (
    <button
      {...buttonRest}
      type={type}
      class={className}
      disabled={disabled || loading}
      aria-busy={loading ? "true" : undefined}
    >
      {content}
    </button>
  );
}
