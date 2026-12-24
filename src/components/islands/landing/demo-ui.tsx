import { useEffect, useRef, useState } from 'preact/hooks';

import type { Translate } from '../../../i18n/core';

/** False while rendering on the server and before hydration, so controls stay inert without JS. */
export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

/** Follows `prefers-reduced-motion`; the examples then jump to the next pause instead of ticking. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

/** Calls `tick` every `delay` ms while `active`. The latest `tick` is used, so it can read fresh state. */
export function useTicker(active: boolean, delay: number, tick: () => void) {
  const saved = useRef(tick);
  saved.current = tick;
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => saved.current(), delay);
    return () => clearInterval(id);
  }, [active, delay]);
}

/**
 * Buttons in the examples turn disabled or disappear once used. When the focused one does, focus moves to
 * `[data-focus-fallback]` or the first enabled button of the block instead of falling back to the page.
 */
export function useFocusRescue<T extends HTMLElement>() {
  const root = useRef<T>(null);
  const last = useRef<HTMLElement | null>(null);
  /** Only a change caused by the visitor moves focus; a run ending on its own never does. */
  const pressed = useRef(0);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const track = (event: FocusEvent) => (last.current = event.target as HTMLElement);
    const press = () => (pressed.current = Date.now());
    element.addEventListener('focusin', track);
    element.addEventListener('click', press);
    return () => {
      element.removeEventListener('focusin', track);
      element.removeEventListener('click', press);
    };
  }, []);
  useEffect(() => {
    const element = root.current;
    const focused = last.current;
    if (!element || !focused || Date.now() - pressed.current > 1000) return;
    const lost = !element.contains(focused) || (focused as HTMLButtonElement).disabled;
    const active = document.activeElement;
    if (!lost || (active && active !== document.body && active !== focused)) return;
    last.current = null;
    const target =
      element.querySelector<HTMLElement>('[data-focus-fallback]') ??
      element.querySelector<HTMLElement>('button:not(:disabled)');
    target?.focus({ preventScroll: true });
  });
  return root;
}

/** Marks a block as an example that never leaves the browser. */
export function DemoTag({ t }: { t: Translate }) {
  return (
    <span class="ld-tag" title={t('Simulated in your browser. Nothing is sent.')}>
      {t('Example')}
    </span>
  );
}

export function DemoNote({ t }: { t: Translate }) {
  return <p class="ld-note">{t('Simulated in your browser. Nothing is sent.')}</p>;
}
