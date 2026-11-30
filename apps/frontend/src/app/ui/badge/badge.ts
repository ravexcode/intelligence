import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type Kind = 'status' | 'origin' | 'role';

const LABELS: Record<string, string> = {
  // issue status
  open: 'Abierto',
  in_progress: 'En progreso',
  in_review: 'En revisión',
  done: 'Hecho',
  closed: 'Cerrado',
  // origin
  web: 'Web',
  zed: 'Zed',
  mcp: 'MCP',
  agent: 'Agente',
  system: 'Sistema',
  // roles
  owner: 'Owner',
  developer: 'Developer',
  reviewer: 'Reviewer',
  viewer: 'Viewer',
};

/** Emphasis uses only the palette: Crimson for "needs attention", neutral otherwise. */
const STRONG = new Set(['in_review', 'owner']);
const SOFT = new Set(['open', 'in_progress', 'agent', 'mcp']);

@Component({
  selector: 'app-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'tone()', '[attr.title]': 'title()' },
  template: `{{ label() }}`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      padding: 0.1rem 0.55rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
      white-space: nowrap;
      border: 1px solid var(--color-border-strong);
      color: var(--color-text-muted);
    }
    :host(.soft) {
      border-color: transparent;
      background: var(--color-accent-soft);
      color: var(--color-accent-strong);
    }
    :host(.strong) {
      border-color: transparent;
      background: var(--color-accent);
      color: var(--color-on-accent);
    }
  `,
})
export class Badge {
  readonly value = input.required<string>();
  readonly kind = input<Kind>('status');

  protected readonly label = computed(() => LABELS[this.value()] ?? this.value());
  protected readonly tone = computed(() =>
    STRONG.has(this.value()) ? 'strong' : SOFT.has(this.value()) ? 'soft' : 'neutral',
  );
  protected readonly title = computed(() =>
    this.kind() === 'origin'
      ? `Origen: ${this.label()}`
      : this.kind() === 'role'
        ? `Rol: ${this.label()}`
        : null,
  );
}
