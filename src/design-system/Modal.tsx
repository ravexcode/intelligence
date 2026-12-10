import type { ComponentChildren, RefObject, TargetedKeyboardEvent, TargetedMouseEvent } from "preact";
import { useEffect, useId, useRef } from "preact/hooks";
import { cx } from "@/design-system/cx";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ModalProps {
  open: boolean;
  /** Se llama al pulsar Escape, el botón cerrar o al cancelar el diálogo. */
  onClose: () => void;
  title: ComponentChildren;
  /** Texto descriptivo enlazado con aria-describedby. */
  description?: ComponentChildren;
  children?: ComponentChildren;
  /** Acciones al pie (botones). */
  footer?: ComponentChildren;
  size?: "sm" | "md" | "lg";
  /** Elemento que recibe el foco al abrir. Si no, `[data-autofocus]` o el primero enfocable. */
  initialFocusRef?: RefObject<HTMLElement>;
  /** Oculta el botón "Cerrar" de la cabecera. */
  hideCloseButton?: boolean;
  /** role="alertdialog" para confirmaciones. */
  role?: "dialog" | "alertdialog";
  class?: string;
}

/**
 * Modal sobre `<dialog>` nativo con showModal(): foco atrapado por el navegador,
 * Escape cierra y el foco vuelve al elemento que lo abrió.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  initialFocusRef,
  hideCloseButton = false,
  role = "dialog",
  class: className,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descId = description ? `${baseId}-desc` : undefined;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const active = document.activeElement;
      returnFocus.current = active instanceof HTMLElement ? active : null;
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      const target = initialFocusRef?.current ?? dialog.querySelector<HTMLElement>("[data-autofocus], [autofocus]") ?? dialog.querySelector<HTMLElement>(FOCUSABLE);
      (target ?? dialog).focus();
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
    if (!open && returnFocus.current) {
      const el = returnFocus.current;
      returnFocus.current = null;
      if (el.isConnected) el.focus();
    }
  }, [open]);

  // Restituye el foco si el modal se desmonta abierto.
  useEffect(
    () => () => {
      const el = returnFocus.current;
      if (el?.isConnected) el.focus();
    },
    [],
  );

  function onCancel(e: Event) {
    e.preventDefault();
    onCloseRef.current();
  }

  function onKeyDown(e: TargetedKeyboardEvent<HTMLDialogElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    }
  }

  function onBackdropClick(e: TargetedMouseEvent<HTMLDialogElement>) {
    if (e.target === e.currentTarget) onCloseRef.current();
  }

  return (
    <dialog
      ref={ref}
      class={cx("ds-modal", `ds-modal--${size}`, className)}
      role={role === "alertdialog" ? "alertdialog" : undefined}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      tabIndex={-1}
      onCancel={onCancel}
      onKeyDown={onKeyDown}
      onClick={onBackdropClick}
    >
      {open && (
        <div class="ds-modal__inner">
          <header class="ds-modal__header">
            <h2 id={titleId} class="ds-modal__title">
              {title}
            </h2>
            {!hideCloseButton && (
              <button type="button" class="ds-modal__close" aria-label="Cerrar" onClick={() => onCloseRef.current()}>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </header>
          {description && (
            <p id={descId} class="ds-modal__description">
              {description}
            </p>
          )}
          {children && <div class="ds-modal__body">{children}</div>}
          {footer && <footer class="ds-modal__footer">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
