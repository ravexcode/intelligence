import type { ComponentChildren } from "preact";
import { signal } from "@preact/signals";
import { cx } from "@/design-system/cx";

export type ToastKind = "success" | "info" | "error";

export interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

export interface ToastOptions {
  kind?: ToastKind;
  /** Milisegundos hasta cerrarse solo. Los errores no se cierran solos por defecto. */
  duration?: number | null;
}

/** Almacén de toasts a nivel de módulo (signal). */
export const toasts = signal<ToastItem[]>([]);
let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export function dismissToast(id: number): void {
  const t = timers.get(id);
  if (t) clearTimeout(t);
  timers.delete(id);
  toasts.value = toasts.value.filter((item) => item.id !== id);
}

export function showToast(message: string, options: ToastOptions = {}): number {
  const kind = options.kind ?? "success";
  const duration = options.duration === undefined ? (kind === "error" ? null : 5000) : options.duration;
  const id = nextId++;
  toasts.value = [...toasts.value, { id, message, kind }];
  if (duration !== null) timers.set(id, setTimeout(() => dismissToast(id), duration));
  return id;
}

export function clearToasts(): void {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  toasts.value = [];
}

/** Acceso a los toasts desde componentes. */
export function useToast() {
  return { show: showToast, dismiss: dismissToast, clear: clearToasts };
}

function ToastList({ items }: { items: ToastItem[] }) {
  return (
    <>
      {items.map((t) => (
        <div key={t.id} class={cx("ds-toast", `ds-toast--${t.kind}`)}>
          <span class="ds-toast__message">{t.message}</span>
          <button type="button" class="ds-toast__close" aria-label="Cerrar aviso" onClick={() => dismissToast(t.id)}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ))}
    </>
  );
}

/**
 * Regiones vivas para los toasts: `role="status"` (educada) para confirmaciones
 * y `role="alert"` para errores. Montar una vez cerca de la raíz.
 */
export function ToastProvider({ children }: { children?: ComponentChildren }) {
  const items = toasts.value;
  return (
    <>
      {children}
      <div class="ds-toast-region">
        <div role="status" aria-live="polite" class="ds-toast-stack">
          <ToastList items={items.filter((t) => t.kind !== "error")} />
        </div>
        <div role="alert" aria-live="assertive" class="ds-toast-stack">
          <ToastList items={items.filter((t) => t.kind === "error")} />
        </div>
      </div>
    </>
  );
}
