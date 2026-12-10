import type { ComponentChildren } from "preact";
import { userMessage, type PaginatedResult } from "@/core";
import { Button, ErrorBlock, Skeleton } from "@/design-system";
import { formatDateTime, formatRelative } from "@/shared/format";
import "@/shared/view.css";

export { QueryError, roleNeeded } from "@/shared/QueryError";

/** From this many rows a list is windowed with VirtualList. */
export const VIRTUALIZE_FROM = 200;

interface ViewHeaderProps {
  title: ComponentChildren;
  /** Link to the parent view. */
  parent?: { href: string; label: string };
  badges?: ComponentChildren;
  actions?: ComponentChildren;
}

/** Breadcrumb, h1 (focused on route change), badges and actions. The view is labelled by `view-title`. */
export function ViewHeader({ title, parent, badges, actions }: ViewHeaderProps) {
  return (
    <header class="vw-header">
      <div class="vw-header__text">
        {parent && (
          <p class="ds-eyebrow">
            <a href={parent.href}>{parent.label}</a>
          </p>
        )}
        <h1 id="view-title" tabIndex={-1}>
          {title}
        </h1>
        {badges && <div class="vw-row">{badges}</div>}
      </div>
      {actions && <div class="vw-header__actions">{actions}</div>}
    </header>
  );
}

export function Loading({ text, rows = 5 }: { text: string; rows?: number }) {
  return (
    <div aria-busy="true">
      <p class="ds-visually-hidden" role="status">
        {text}
      </p>
      <Skeleton shape="row" count={rows} />
    </div>
  );
}

/** "Cargar más" with its own error, so loaded rows stay on screen. `what`: "más runs". */
export function LoadMore({ list, what }: { list: Pick<PaginatedResult<unknown>, "hasMore" | "loadMore" | "loadingMore" | "loadMoreError">; what: string }) {
  if (!list.hasMore && !list.loadMoreError) return null;
  return (
    <div class="vw-row">
      {list.hasMore && (
        <Button variant="secondary" onClick={list.loadMore} loading={list.loadingMore}>
          Cargar {what}
        </Button>
      )}
      {list.loadMoreError && (
        <ErrorBlock
          headingLevel={3}
          title={`No pudimos cargar ${what}`}
          message={userMessage(list.loadMoreError.code)}
          requestId={list.loadMoreError.requestId}
          onRetry={list.loadMore}
        />
      )}
    </div>
  );
}

/** Relative time with the exact date in its title. */
export function TimeAgo({ value }: { value: string }) {
  return (
    <time dateTime={value} title={formatDateTime(value)}>
      {formatRelative(value)}
    </time>
  );
}
