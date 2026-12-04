import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { COPY, detectLang, EmailError, Lang, readLang, storeLang } from './coming-soon.i18n';
import { LandingControls } from './landing-controls';
import { Ribbons } from './ribbons';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Public "coming soon" landing (`/coming-soon`). Light and dark, English and Spanish,
 * no app chrome (see app.ts).
 * There is no waitlist endpoint yet: nothing is sent or stored, and the copy says so.
 */
@Component({
  selector: 'app-coming-soon',
  imports: [LandingControls, Ribbons],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './coming-soon.html',
  styleUrls: ['./coming-soon.css', './liquid-glass.css', './email-field.css'],
})
export class ComingSoon {
  private readonly emailInput = viewChild.required<ElementRef<HTMLInputElement>>('emailInput');

  protected readonly year = new Date().getFullYear();
  protected readonly lang = signal<Lang>(detectLang(readLang(), navigator.languages));
  protected readonly copy = computed(() => COPY[this.lang()]);
  protected readonly email = signal('');
  /** A key, not a message, so that it follows the language. */
  protected readonly error = signal<EmailError | null>(null);
  protected readonly notice = signal(false);

  constructor() {
    const title = inject(Title);
    const root = inject(DOCUMENT).documentElement;
    const appLang = root.lang;
    effect(() => {
      root.lang = this.lang();
      title.setTitle(this.copy().title);
    });
    // The other views stay in the language of index.html; the router sets their titles.
    inject(DestroyRef).onDestroy(() => (root.lang = appLang));
  }

  protected setLang(lang: Lang): void {
    this.lang.set(lang);
    storeLang(lang);
  }

  protected onInput(value: string): void {
    this.email.set(value);
    this.notice.set(false);
    // While typing only clear or update the error, never raise one.
    if (this.error()) this.error.set(emailError(value));
  }

  protected onBlur(): void {
    if (this.email()) this.error.set(emailError(this.email()));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const error = emailError(this.email());
    this.error.set(error);
    this.notice.set(!error);
    if (error) this.emailInput().nativeElement.focus();
    // TODO(waitlist-api): when the backend exposes a waitlist endpoint, call it here (through a
    // consumer in `services/`) and replace the "not open yet" notice with the real result.
  }
}

/** What is wrong with an address, or null when it looks usable. */
export function emailError(value: string): EmailError | null {
  const email = value.trim();
  if (!email) return 'required';
  return EMAIL.test(email) ? null : 'invalid';
}
