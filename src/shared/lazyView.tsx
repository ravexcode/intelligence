import type { ComponentChildren, ComponentType } from "preact";
import { lazy, Suspense } from "preact/compat";

type PropsOf<C> = C extends ComponentType<infer P> ? P : never;

function lazyComponent<P extends object>(
  load: () => Promise<ComponentType<P>>,
  name: string,
  fallback: () => ComponentChildren,
): ComponentType<P> {
  const Lazy = lazy(() => load().then((component) => ({ default: component })));
  function LazyView(props: P) {
    return (
      <Suspense fallback={fallback()}>
        <Lazy {...props} />
      </Suspense>
    );
  }
  LazyView.displayName = `lazyView(${name})`;
  return LazyView;
}

/**
 * Route-level code splitting with Preact's own lazy/Suspense. Props come from the named export:
 *   const HomePage = lazyView(() => import("@/pages/home/HomePage"), "HomePage", loading);
 */
export function lazyView<M extends Record<string, unknown>, K extends keyof M & string>(
  load: () => Promise<M>,
  exportName: K,
  fallback: () => ComponentChildren = () => null,
): ComponentType<PropsOf<M[K]>> {
  const component = lazyComponent(() => load().then((m) => m[exportName] as ComponentType<object>), exportName, fallback);
  return component as ComponentType<PropsOf<M[K]>>;
}
