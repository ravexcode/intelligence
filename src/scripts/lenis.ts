import Lenis from 'lenis';

declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

/**
 * Site-wide smooth scrolling with Lenis.
 * Respects reduced motion, survives Astro page scripts and can be
 * extended by pages (e.g. ScrollTrigger.update on the landing page).
 */
export function initLenis(): Lenis | null {
  if (typeof window === 'undefined') return null;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if (window.__lenis) return window.__lenis;

  const lenis = new Lenis({
    duration: 1.05,
    smoothWheel: true,
    wheelMultiplier: 1,
    touchMultiplier: 1.3,
    anchors: true,
  });

  window.__lenis = lenis;

  let frame = 0;
  const raf = (time: number) => {
    lenis.raf(time);
    frame = requestAnimationFrame(raf);
  };
  frame = requestAnimationFrame(raf);

  window.addEventListener(
    'pagehide',
    () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
      window.__lenis = undefined;
    },
    { once: true },
  );

  return lenis;
}
