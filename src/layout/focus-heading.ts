/** How long a slow view may take to load before focus is left alone. */
const GIVE_UP_MS = 10_000;

let stop: (() => void) | null = null;

/**
 * Moves focus to the h1 of the new view after a route change. Views load
 * lazily and replace their h1 when data arrives, so it keeps watching until
 * the user acts or time runs out.
 */
export function focusHeadingOnLoad(): void {
  stop?.();
  const apply = () => {
    const h1 = document.querySelector<HTMLElement>("main h1");
    // A dialog opened by the URL (?crear=1) keeps its own focus.
    if (h1 && h1 !== document.activeElement && !document.querySelector("dialog[open], [role='dialog']")) h1.focus();
  };
  const observer = new MutationObserver(apply);
  observer.observe(document.body, { childList: true, subtree: true });
  const timer = setTimeout(() => stop?.(), GIVE_UP_MS);
  const onUserAction = () => stop?.();
  addEventListener("pointerdown", onUserAction, true);
  addEventListener("keydown", onUserAction, true);
  stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    removeEventListener("pointerdown", onUserAction, true);
    removeEventListener("keydown", onUserAction, true);
    stop = null;
  };
  queueMicrotask(apply);
}
