import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Staggered entrance for the element's direct children (GSAP, lazy-loaded).
 * Respects `prefers-reduced-motion`: content is shown instantly, nothing animates.
 *
 *   <section appReveal [revealStagger]="0.08">...</section>
 */
@Directive({ selector: '[appReveal]' })
export class Reveal {
  readonly revealStagger = input(0.08);
  readonly revealY = input(16);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);

    afterNextRender(async () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const { gsap } = await import('gsap');
      const tween = gsap.from(Array.from(host.children), {
        autoAlpha: 0,
        y: this.revealY(),
        duration: 0.6,
        ease: 'power3.out',
        stagger: this.revealStagger(),
        clearProps: 'all',
      });
      destroyRef.onDestroy(() => tween.kill());
    });
  }
}
