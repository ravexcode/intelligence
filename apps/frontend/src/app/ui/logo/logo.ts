import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

/**
 * Brand mark + wordmark. Uses the official SVG from `brand/logo/intelligence-logo.svg`
 * (copied to /brand/logo at build). If the file is missing, only the wordmark is shown:
 * the mark is never redrawn or approximated (see brand/logo/README.md).
 */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!markMissing()) {
      <img
        src="/brand/logo/intelligence-logo.svg"
        alt=""
        [width]="size()"
        [height]="size()"
        (error)="markMissing.set(true)"
      />
    }
    @if (wordmark()) {
      <span class="wordmark">Intelligence</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }
    img {
      display: block;
    }
    .wordmark {
      font-family: var(--font-heading);
      font-weight: 600;
      font-size: 1.05rem;
      line-height: 1;
      color: var(--color-text);
    }
  `,
})
export class Logo {
  /** 22px in the header (brand guide). Standalone use: never below 48px. */
  readonly size = input(22);
  readonly wordmark = input(true);
  protected readonly markMissing = signal(false);
}
