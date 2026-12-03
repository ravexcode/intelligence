import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Decorative blurred light ribbons behind the coming-soon page (inline SVG, brand colors only). */
@Component({
  selector: 'app-ribbons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs>
        <linearGradient id="cs-crimson" gradientUnits="userSpaceOnUse" x1="100" x2="1100">
          <stop offset="0" class="tail" />
          <stop offset="0.35" class="core" />
          <stop offset="0.65" class="glow" />
          <stop offset="1" class="tail" />
        </linearGradient>
        <linearGradient id="cs-graphite" gradientUnits="userSpaceOnUse" x1="100" x2="1100">
          <stop offset="0" class="shade" stop-opacity="0" />
          <stop offset="0.5" class="shade" />
          <stop offset="1" class="shade" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g class="soft" fill="none" stroke-linecap="round">
        <path
          stroke="url(#cs-graphite)"
          stroke-width="150"
          d="M120 430C330 190 520 180 700 300S960 480 1120 330"
        />
        <path
          stroke="url(#cs-crimson)"
          stroke-width="55"
          d="M300 480C480 440 590 190 760 240S900 440 1040 460"
        />
      </g>
      <g class="sharp" fill="none" stroke="url(#cs-crimson)" stroke-linecap="round">
        <path stroke-width="12" d="M80 460C260 250 500 330 640 260S760 90 860 130" />
        <path stroke-width="7" d="M150 520C380 330 560 470 780 360S1000 260 1130 300" />
        <path stroke-width="4" d="M420 140C640 60 640 330 820 380S1030 500 1100 470" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0 0 auto;
      block-size: min(100%, 52rem);
      z-index: -1;
      pointer-events: none;
      /* Fade the edges into the canvas. */
      mask-image: radial-gradient(closest-side, black 45%, transparent);
    }
    /* Light mode keeps the ribbons pale so that ink stays readable over them. */
    .tail {
      stop-color: light-dark(var(--crimson-200), var(--crimson-800));
      stop-opacity: 0;
    }
    .core {
      stop-color: light-dark(var(--crimson-400), var(--crimson-600));
    }
    .glow {
      stop-color: light-dark(var(--crimson-300), var(--crimson-500));
    }
    .shade {
      stop-color: light-dark(var(--paper-300), var(--graphite-600));
    }
    svg {
      inline-size: 100%;
      block-size: 100%;
    }
    .soft {
      filter: blur(32px);
    }
    .sharp {
      filter: blur(5px);
      opacity: 0.75;
    }
    @media (prefers-reduced-motion: no-preference) {
      path {
        animation: drift 14s ease-in-out infinite alternate;
      }
      path:nth-child(2) {
        animation-duration: 19s;
        animation-direction: alternate-reverse;
      }
    }
    @keyframes drift {
      from {
        transform: translate(-24px, 10px);
      }
      to {
        transform: translate(24px, -14px);
      }
    }
  `,
})
export class Ribbons {}
