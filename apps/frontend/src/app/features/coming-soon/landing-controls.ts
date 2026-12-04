import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ThemeService } from '../../core/theme/theme.service';
import { COPY, Lang } from './coming-soon.i18n';

/** Language switch and light/dark toggle of the landing, in the same liquid glass. */
@Component({
  selector: 'app-landing-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="glass languages" role="group" [attr.aria-label]="copy().language">
      <button
        type="button"
        lang="en"
        aria-label="ENG, English"
        [attr.aria-pressed]="lang() === 'en'"
        (click)="langChange.emit('en')"
      >
        ENG
      </button>
      <button
        type="button"
        lang="es"
        aria-label="ESP, Español"
        [attr.aria-pressed]="lang() === 'es'"
        (click)="langChange.emit('es')"
      >
        ESP
      </button>
    </div>
    <button
      type="button"
      class="glass theme"
      [attr.aria-label]="theme.scheme() === 'dark' ? copy().toLight : copy().toDark"
      (click)="theme.toggle()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        @if (theme.scheme() === 'dark') {
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"
          />
        } @else {
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        }
      </svg>
    </button>
  `,
  styleUrls: ['./liquid-glass.css', './landing-controls.css'],
})
export class LandingControls {
  protected readonly theme = inject(ThemeService);
  readonly lang = input.required<Lang>();
  readonly langChange = output<Lang>();
  protected readonly copy = computed(() => COPY[this.lang()]);
}
