import type { ComponentChildren, ComponentType } from "preact";
import { lazy, Suspense } from "preact/compat";

/**
 * Route-level code splitting with Preact's own lazy/Suspense:
 *   const IssuesView = lazyView(() => import("@/issues/IssuesView"), "IssuesView", () => <Skeleton />);
 */
export function lazyView<P extends object, M extends Record<string, unknown>>(
  load: () => Promise<M>,
  exportName: keyof M & string,
  fallback: () => ComponentChildren = () => null,
): ComponentType<P> {
  const Lazy = lazy(() => load().then((m) => ({ default: m[exportName] as ComponentType<P> })));
  function LazyView(props: P) {
    return (
      <Suspense fallback={fallback()}>
        <Lazy {...props} />
      </Suspense>
    );
  }
  LazyView.displayName = `lazyView(${exportName})`;
  return LazyView;
}
