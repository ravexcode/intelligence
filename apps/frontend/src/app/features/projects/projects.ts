import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import type { ApiError } from '../../core/api/api-error';
import { ProjectsService } from '../../services/projects/projects.service';

@Component({
  selector: 'app-projects',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <h1>Proyectos</h1>
      <p class="muted">Cada proyecto agrupa repos, issues y workflows.</p>
    </header>

    <form class="card create" (submit)="create($event)" [attr.aria-busy]="saving()">
      <label for="name">Nombre del proyecto</label>
      <div class="row">
        <input
          id="name"
          name="name"
          required
          maxlength="120"
          placeholder="p. ej. Intelligence Web"
          [value]="name()"
          (input)="name.set($any($event.target).value)"
          autocomplete="off"
        />
        <button type="submit" class="button primary" [disabled]="saving() || !name().trim()">
          {{ saving() ? 'Creando…' : 'Crear' }}
        </button>
      </div>
      @if (formError(); as error) {
        <p class="error" role="alert">
          {{ error.message }}
          @for (detail of error.details; track detail) {
            <br /><small>{{ detail }}</small>
          }
        </p>
      }
    </form>

    @if (page.error(); as error) {
      <div class="card error" role="alert">
        <p>{{ asApiError(error).message }}</p>
        <button type="button" class="button ghost" (click)="page.reload()">Reintentar</button>
      </div>
    } @else if (page.isLoading() && !page.hasValue()) {
      <ul class="list" aria-busy="true">
        @for (i of [1, 2, 3]; track i) {
          <li class="card skeleton"></li>
        }
      </ul>
    } @else if (items().length === 0) {
      <div class="card empty">
        <p>Aún no tienes proyectos. Crea el primero arriba.</p>
      </div>
    } @else {
      <ul class="list">
        @for (project of items(); track project.id) {
          <li class="card item" animate.enter="enter" animate.leave="leave">
            <div>
              <strong>{{ project.name }}</strong>
              <small class="muted">Creado {{ project.createdAt | date: 'mediumDate' }}</small>
            </div>
            <button
              type="button"
              class="button ghost danger"
              (click)="remove(project.id, project.name)"
              [attr.aria-label]="'Eliminar ' + project.name"
            >
              Eliminar
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class Projects {
  private readonly projects = inject(ProjectsService);
  protected readonly page = this.projects.list(signal({ limit: 50 }));
  protected readonly items = computed(() => (this.page.hasValue() ? this.page.value().items : []));

  protected readonly name = signal('');
  protected readonly saving = signal(false);
  protected readonly formError = signal<ApiError | null>(null);

  protected create(event: Event): void {
    event.preventDefault();
    this.saving.set(true);
    this.formError.set(null);
    this.projects.create({ name: this.name().trim() }).subscribe({
      next: () => {
        this.name.set('');
        this.saving.set(false);
        this.page.reload();
      },
      error: (error: ApiError) => {
        this.formError.set(error);
        this.saving.set(false);
      },
    });
  }

  protected remove(id: string, name: string): void {
    if (!confirm(`¿Eliminar "${name}"? Esta acción no se puede deshacer.`)) return;
    this.projects.remove(id).subscribe({
      next: () => this.page.reload(),
      error: (error: ApiError) => this.formError.set(error),
    });
  }

  protected asApiError(error: unknown): ApiError {
    return error as ApiError;
  }
}
