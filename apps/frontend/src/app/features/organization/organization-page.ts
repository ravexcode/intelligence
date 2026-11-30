import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ApiError } from '../../core/api/api-error';
import { CAN } from '../../services/api-page';
import { OrganizationsService } from '../../services/organizations/organizations.service';
import { ProjectsService } from '../../services/projects/projects.service';
import { Badge } from '../../ui/badge/badge';
import { Modal } from '../../ui/modal/modal';
import { EmptyState, ErrorState, LoadingState } from '../../ui/state/state';

/** /o/:orgId — the organization's projects. */
@Component({
  selector: 'app-organization-page',
  imports: [RouterLink, DatePipe, Badge, Modal, LoadingState, ErrorState, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (org.error()) {
      <app-error-state [error]="$any(org.error())" (retry)="org.reload()" />
    } @else {
      <header class="page-header">
        <div>
          <p class="eyebrow">Organización</p>
          <h1>{{ org.hasValue() ? org.value().name : '…' }}</h1>
        </div>
        <div class="actions">
          @if (org.hasValue()) {
            <app-badge kind="role" [value]="org.value().role" />
          }
          @if (canWrite()) {
            <button type="button" class="button primary" (click)="creating.set(true)">
              Nuevo Proyecto
            </button>
          }
        </div>
      </header>

      <h2>Proyectos</h2>
      @if (projects.error()) {
        <app-error-state [error]="$any(projects.error())" (retry)="projects.reload()" />
      } @else if (!projects.hasValue()) {
        <app-loading-state label="Cargando proyectos…" />
      } @else if (projects.value().items.length === 0) {
        <app-empty-state
          title="Todavía no hay proyectos"
          hint="Un proyecto agrupa uno o varios repos, sus issues y su revisión antes de merge."
        >
          @if (canWrite()) {
            <button type="button" class="button primary" (click)="creating.set(true)">
              Crear el primero
            </button>
          }
        </app-empty-state>
      } @else {
        <ul class="grid">
          @for (project of projects.value().items; track project.id) {
            <li>
              <a class="card project" [routerLink]="['/o', orgId(), 'p', project.id]">
                <strong>{{ project.name }}</strong>
                @if (project.description) {
                  <span class="muted">{{ project.description }}</span>
                }
                <span class="meta">
                  {{ project.repoCount }} {{ project.repoCount === 1 ? 'repo' : 'repos' }} ·
                  {{ project.openIssueCount }} issues abiertos ·
                  {{ project.createdAt | date: 'mediumDate' }}
                </span>
              </a>
            </li>
          }
        </ul>
      }

      <app-modal heading="Nuevo Proyecto" [open]="creating()" (closed)="creating.set(false)">
        <form class="form" (submit)="create($event)">
          <label for="project-name">Nombre</label>
          <input
            id="project-name"
            name="name"
            required
            maxlength="120"
            autocomplete="off"
            autofocus
            [value]="name()"
            (input)="name.set($any($event.target).value)"
          />
          <label for="project-description">Descripción <span class="muted">(opcional)</span></label>
          <textarea
            id="project-description"
            name="description"
            maxlength="2000"
            rows="3"
            [value]="description()"
            (input)="description.set($any($event.target).value)"
          ></textarea>
          @if (formError(); as error) {
            <p class="form-error" role="alert">{{ error.message }}</p>
          }
          <div class="form-actions">
            <button type="submit" class="button primary" [disabled]="saving() || !name().trim()">
              {{ saving() ? 'Creando…' : 'Crear proyecto' }}
            </button>
          </div>
        </form>
      </app-modal>
    }
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
      gap: 1rem;
      padding: 0;
      list-style: none;
    }
    .project {
      display: grid;
      gap: 0.35rem;
      block-size: 100%;
      color: inherit;
      text-decoration: none;
      transition: border-color 160ms var(--ease-out);
    }
    .project:hover {
      border-color: var(--color-accent);
    }
    .meta {
      font-size: 0.8rem;
      color: var(--color-text-muted);
    }
  `,
})
export class OrganizationPage {
  readonly orgId = input.required<string>();
  private readonly organizations = inject(OrganizationsService);
  private readonly projectsApi = inject(ProjectsService);

  protected readonly org = this.organizations.get(this.orgId);
  protected readonly projects = this.projectsApi.list(this.orgId);
  protected readonly canWrite = computed(() =>
    CAN.write(this.org.hasValue() ? this.org.value().role : undefined),
  );

  protected readonly creating = signal(false);
  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly saving = signal(false);
  protected readonly formError = signal<ApiError | null>(null);

  protected create(event: Event): void {
    event.preventDefault();
    this.saving.set(true);
    this.formError.set(null);
    this.projectsApi
      .create(this.orgId(), {
        name: this.name().trim(),
        description: this.description().trim() || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.creating.set(false);
          this.name.set('');
          this.description.set('');
          this.projects.reload();
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          this.formError.set(error);
        },
      });
  }
}
