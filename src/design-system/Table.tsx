import type { ComponentChildren, TargetedKeyboardEvent } from "preact";
import { useRef, useState } from "preact/hooks";
import { cx } from "@/design-system/cx";

export type SortDirection = "ascending" | "descending";

export interface TableSort {
  key: string;
  direction: SortDirection;
}

export interface TableColumn<T> {
  key: string;
  header: ComponentChildren;
  /** Contenido de la celda. Por defecto, `row[key]`. */
  render?: (row: T) => ComponentChildren;
  /** Cifra: alineada a la derecha en Mono tabular. */
  numeric?: boolean;
  /** Texto en Mono (IDs, hashes, duraciones). */
  mono?: boolean;
  sortable?: boolean;
  /** La primera columna con `rowHeader` se marca como `<th scope="row">`. */
  rowHeader?: boolean;
}

export interface TableProps<T> {
  /** Título de la tabla (obligatorio para lectores de pantalla). */
  caption: ComponentChildren;
  /** Oculta visualmente el caption pero lo mantiene accesible. */
  captionHidden?: boolean;
  columns: TableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  sort?: TableSort | null;
  onSortChange?: (sort: TableSort) => void;
  /** Navegación por filas con flechas, Inicio y Fin (roving tabindex). */
  keyboardNavigation?: boolean;
  /** Enter sobre una fila (con keyboardNavigation). */
  onRowActivate?: (row: T) => void;
  /** Selección: Espacio alterna la fila. Convierte la tabla en grid seleccionable. */
  selectedKeys?: ReadonlySet<string>;
  onToggleRow?: (row: T) => void;
  class?: string;
}

function defaultCell<T>(row: T, key: string): ComponentChildren {
  const value = (row as Record<string, unknown>)[key];
  if (value === null || value === undefined) return "—";
  return String(value);
}

/** Tabla semántica con orden accesible (aria-sort) y navegación por teclado opcional. */
export function Table<T>({
  caption,
  captionHidden = false,
  columns,
  rows,
  getRowKey,
  sort,
  onSortChange,
  keyboardNavigation = false,
  onRowActivate,
  selectedKeys,
  onToggleRow,
  class: className,
}: TableProps<T>) {
  const [activeIndex, setActiveIndex] = useState(0);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const selectable = Boolean(onToggleRow);
  const navigable = keyboardNavigation || selectable;
  const current = Math.min(activeIndex, Math.max(rows.length - 1, 0));

  function focusRow(index: number) {
    const target = Math.max(0, Math.min(rows.length - 1, index));
    setActiveIndex(target);
    const el = bodyRef.current?.querySelectorAll<HTMLTableRowElement>("tr")[target];
    el?.focus();
  }

  function onRowKeyDown(e: TargetedKeyboardEvent<HTMLTableRowElement>, row: T, index: number) {
    if (e.target !== e.currentTarget) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        focusRow(index + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        focusRow(index - 1);
        break;
      case "Home":
        e.preventDefault();
        focusRow(0);
        break;
      case "End":
        e.preventDefault();
        focusRow(rows.length - 1);
        break;
      case "Enter":
        if (onRowActivate) {
          e.preventDefault();
          onRowActivate(row);
        }
        break;
      case " ":
        if (onToggleRow) {
          e.preventDefault();
          onToggleRow(row);
        }
        break;
    }
  }

  function toggleSort(col: TableColumn<T>) {
    if (!onSortChange) return;
    const direction: SortDirection = sort?.key === col.key && sort.direction === "ascending" ? "descending" : "ascending";
    onSortChange({ key: col.key, direction });
  }

  return (
    <div class={cx("ds-table-wrap", className)}>
      <table class="ds-table" role={selectable ? "grid" : undefined} aria-multiselectable={selectable ? "true" : undefined}>
        <caption class={captionHidden ? "ds-visually-hidden" : "ds-table__caption"}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => {
              const isSorted = sort?.key === col.key;
              const ariaSort = col.sortable ? (isSorted ? sort.direction : "none") : undefined;
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={ariaSort}
                  class={cx("ds-table__th", col.numeric && "ds-table__cell--numeric")}
                >
                  {col.sortable && onSortChange ? (
                    <button type="button" class="ds-table__sort" onClick={() => toggleSort(col)}>
                      {col.header}
                      <span
                        class={cx(
                          "ds-table__sort-icon",
                          isSorted && `ds-table__sort-icon--${sort.direction}`,
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {rows.map((row, index) => {
            const key = getRowKey(row);
            const selected = selectedKeys?.has(key) ?? false;
            return (
              <tr
                key={key}
                class={cx("ds-table__row", navigable && "ds-table__row--navigable", selected && "ds-table__row--selected")}
                tabIndex={navigable ? (index === current ? 0 : -1) : undefined}
                aria-selected={selectable ? (selected ? "true" : "false") : undefined}
                onKeyDown={navigable ? (e) => onRowKeyDown(e, row, index) : undefined}
                onFocus={navigable ? () => setActiveIndex(index) : undefined}
              >
                {columns.map((col) => {
                  const content = col.render ? col.render(row) : defaultCell(row, col.key);
                  const cls = cx(
                    "ds-table__cell",
                    col.numeric && "ds-table__cell--numeric",
                    (col.mono || col.numeric) && "ds-mono",
                  );
                  return col.rowHeader ? (
                    <th key={col.key} scope="row" class={cls}>
                      {content}
                    </th>
                  ) : (
                    <td key={col.key} class={cls}>
                      {content}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
