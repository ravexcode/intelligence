import type { ComponentChildren, TargetedKeyboardEvent } from "preact";
import { useEffect, useId, useRef, useState } from "preact/hooks";
import { cx } from "@/design-system/cx";

export interface MenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  /** Acción destructiva (texto en rojo de detalle). */
  destructive?: boolean;
}

export interface MenuProps {
  /** Contenido visible del botón disparador. */
  label: ComponentChildren;
  /** Nombre accesible si `label` no es texto (p. ej. un avatar). */
  ariaLabel?: string;
  items: MenuItem[];
  align?: "start" | "end";
  variant?: "secondary" | "ghost";
  class?: string;
}

/** Menú de acciones: botón con aria-haspopup, flechas, Inicio/Fin, Escape y Tab cierran. */
export function Menu({ label, ariaLabel, items, align = "start", variant = "ghost", class: className }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const menuId = `${id}-menu`;
  const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  function openAt(index: number | undefined) {
    if (index === undefined) return;
    setActive(index);
    setOpen(true);
  }

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  function move(delta: 1 | -1) {
    const pos = enabled.indexOf(active);
    const next = enabled[(pos + delta + enabled.length) % enabled.length];
    if (next !== undefined) setActive(next);
  }

  function onButtonKeyDown(e: TargetedKeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openAt(enabled[0]);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openAt(enabled[enabled.length - 1]);
    }
  }

  function select(item: MenuItem) {
    if (item.disabled) return;
    close(true);
    item.onSelect();
  }

  function onMenuKeyDown(e: TargetedKeyboardEvent<HTMLUListElement>) {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        break;
      case "Home":
        e.preventDefault();
        if (enabled[0] !== undefined) setActive(enabled[0]);
        break;
      case "End":
        e.preventDefault();
        if (enabled.length) setActive(enabled[enabled.length - 1] as number);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
    }
  }

  return (
    <div class={cx("ds-menu", className)} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        class={cx("ds-button", `ds-button--${variant}`, "ds-button--sm")}
        aria-haspopup="menu"
        aria-expanded={open ? "true" : "false"}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? close(false) : openAt(enabled[0]))}
        onKeyDown={onButtonKeyDown}
      >
        <span class="ds-button__label">{label}</span>
        <span class="ds-menu__chevron" aria-hidden="true" />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={menuId}
          role="menu"
          aria-label={ariaLabel ?? (typeof label === "string" ? label : undefined)}
          class={cx("ds-menu__list", `ds-menu__list--${align}`)}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item, i) => (
            <li
              key={item.id}
              role="menuitem"
              tabIndex={i === active ? 0 : -1}
              aria-disabled={item.disabled ? "true" : undefined}
              class={cx("ds-menu__item", item.destructive && "ds-menu__item--destructive")}
              onClick={() => select(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select(item);
                }
              }}
            >
              {item.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
