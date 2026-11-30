import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';

let nextId = 0;

/**
 * Native modal <dialog> (top layer, focus containment, Esc/back gesture, focus return).
 * No role/aria-modal/focus trap on purpose: the platform provides them.
 * Put `autofocus` on the first field of the projected content.
 */
@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog [attr.aria-labelledby]="titleId" closedby="any" (close)="closed.emit()">
      <header>
        <h1 [id]="titleId">{{ heading() }}</h1>
        <button
          type="button"
          class="button ghost icon"
          aria-label="Cerrar"
          (click)="dialog.close()"
        >
          ✕
        </button>
      </header>
      <ng-content />
    </dialog>
  `,
  styles: `
    dialog {
      inline-size: min(100% - 2rem, 34rem);
      padding: 1.5rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      background: var(--color-bg);
      color: var(--color-text);
    }
    dialog:modal {
      overscroll-behavior: contain;
    }
    dialog::backdrop {
      background: color-mix(in oklab, var(--graphite-900) 60%, transparent);
      overflow: hidden;
      overscroll-behavior: contain;
    }
    header {
      display: flex;
      align-items: start;
      justify-content: space-between;
      gap: 1rem;
      margin-block-end: 1rem;
    }
    h1 {
      font-size: 1.35rem;
      margin: 0;
    }
  `,
})
export class Modal {
  readonly heading = input.required<string>();
  readonly open = input(false);
  readonly closed = output<void>();
  protected readonly titleId = `modal-title-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) dialog.showModal();
      if (!this.open() && dialog.open) dialog.close();
    });
  }
}
