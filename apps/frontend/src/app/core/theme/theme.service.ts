import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';

type Scheme = 'light' | 'dark';
const KEY = 'color-scheme';

/**
 * Two-state light/dark toggle over the system preference.
 * The override lives in `<meta name="color-scheme">` (styles.css maps it to `color-scheme`);
 * index.html applies the stored value before first paint. Storing it is a UI preference, not data.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly media = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  private readonly system = signal<Scheme>(this.media?.matches ? 'dark' : 'light');
  private readonly stored = signal<Scheme | null>(read());

  readonly scheme = computed<Scheme>(() => this.stored() ?? this.system());

  constructor() {
    this.media?.addEventListener('change', (e) => this.system.set(e.matches ? 'dark' : 'light'));
    addEventListener('storage', (e) => {
      if (e.key === KEY) this.apply(read());
    });
  }

  toggle(): void {
    const target: Scheme = this.scheme() === 'dark' ? 'light' : 'dark';
    // Back to the system preference: drop the override instead of pinning it.
    this.apply(target === this.system() ? null : target);
    write(this.stored());
  }

  private apply(value: Scheme | null): void {
    this.stored.set(value);
    this.document
      .querySelector('meta[name="color-scheme"]')
      ?.setAttribute('content', value ?? 'light dark');
  }
}

function read(): Scheme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function write(value: Scheme | null): void {
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the theme still applies for this visit.
  }
}
