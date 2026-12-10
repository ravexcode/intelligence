import type { ComponentChildren, JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

export interface VirtualListProps<T> {
  items: readonly T[];
  /** Fixed row height in px. */
  itemHeight: number;
  /** Viewport height in px. */
  height: number;
  renderItem: (item: T, index: number) => ComponentChildren;
  getKey: (item: T, index: number) => string | number;
  /** Extra rows rendered above and below the viewport. */
  overscan?: number;
  /** Accessible name of the list. */
  ariaLabel?: string;
  class?: string;
  /** Called when the last rows come into view (e.g. load the next page). */
  onEndReached?: () => void;
}

/**
 * Windowed list with fixed row height, no dependencies. Only visible rows plus
 * overscan are in the DOM. Use from ~200 rows; below that a plain list is fine.
 */
export function VirtualList<T>(props: VirtualListProps<T>) {
  const { items, itemHeight, height, renderItem, getKey, overscan = 6, ariaLabel, onEndReached } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const total = items.length * itemHeight;
  const start = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const end = Math.min(items.length, Math.ceil((scrollTop + height) / itemHeight) + overscan);

  const endReached = end >= items.length && items.length > 0;
  const endRef = useRef(onEndReached);
  endRef.current = onEndReached;
  useEffect(() => {
    if (endReached) endRef.current?.();
  }, [endReached, items.length]);

  const rows: JSX.Element[] = [];
  for (let i = start; i < end; i++) {
    const item = items[i] as T;
    rows.push(
      <div
        key={getKey(item, i)}
        role="listitem"
        aria-setsize={items.length}
        aria-posinset={i + 1}
        style={{ position: "absolute", top: `${i * itemHeight}px`, left: 0, right: 0, height: `${itemHeight}px` }}
      >
        {renderItem(item, i)}
      </div>,
    );
  }

  return (
    <div
      ref={ref}
      class={props.class}
      role="list"
      aria-label={ariaLabel}
      tabIndex={0}
      style={{ height: `${height}px`, overflowY: "auto", position: "relative" }}
      onScroll={(e) => setScrollTop((e.currentTarget as HTMLDivElement).scrollTop)}
    >
      <div style={{ height: `${total}px`, position: "relative" }}>{rows}</div>
    </div>
  );
}
