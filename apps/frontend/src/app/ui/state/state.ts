import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ApiError } from '../../core/api/api-error';

/** Loading placeholder (skeleton rows). Announced once to assistive tech. */
@Component({
  selector: 'app-loading-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="visually-hidden" role="status">{{ label() }}</span>
    @for (row of rowsArray(); track $index) {
      <div class="skeleton" aria-hidden="true"></div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.75rem;
    }
    .skeleton {
      block-size: 3.5rem;
      border-radius: var(--radius);
      background: var(--color-surface);
      animation: pulse 1.4s ease-in-out infinite;
    }
    @keyframes pulse {
      50% {
        opacity: 0.55;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .skeleton {
        animation: none;
      }
    }
  `,
})
export class LoadingState {
  readonly label = input('Cargando…');
  readonly rows = input(3);
  protected rowsArray(): number[] {
    return Array.from({ length: this.rows() }, (_, i) => i);
  }
}

/** Empty state: what is missing + what to do next (projected actions). */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="title">{{ title() }}</p>
    @if (hint()) {
      <p class="hint">{{ hint() }}</p>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: 0.5rem;
      padding: 2.5rem 1.5rem;
      text-align: center;
      border: 1px dashed var(--color-border-strong);
      border-radius: var(--radius);
    }
    .title {
      margin: 0;
      font-weight: 600;
    }
    .hint {
      margin: 0;
      color: var(--color-text-muted);
      max-inline-size: 40ch;
    }
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly hint = input<string>();
}

/** Error state with retry. Shows the friendly message and the request id for support. */
@Component({
  selector: 'app-error-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="message">{{ error()?.message ?? 'Algo salió mal. Inténtalo de nuevo.' }}</p>
    @if (error()?.requestId) {
      <p class="request">
        Código de soporte: <code>{{ error()?.requestId }}</code>
      </p>
    }
    <button type="button" class="button" (click)="retry.emit()">Reintentar</button>
  `,
  host: { role: 'alert' },
  styles: `
    :host {
      display: grid;
      justify-items: start;
      gap: 0.5rem;
      padding: 1.25rem 1.5rem;
      border-radius: var(--radius);
      border: 1px solid var(--color-danger);
      background: var(--color-accent-soft);
    }
    p {
      margin: 0;
    }
    .message {
      font-weight: 600;
      color: var(--color-danger);
    }
    .request {
      font-size: 0.85rem;
      color: var(--color-text-muted);
    }
  `,
})
export class ErrorState {
  readonly error = input<ApiError | undefined>();
  readonly retry = output<void>();
}
