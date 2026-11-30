import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ApiError } from '../../core/api/api-error';
import { CAN } from '../../services/api-page';
import {
  ISSUE_STATUSES,
  IssuesService,
  type IssueStatus,
} from '../../services/issues/issues.service';
import { OrganizationsService } from '../../services/organizations/organizations.service';
import { Badge } from '../../ui/badge/badge';
import { ErrorState, LoadingState } from '../../ui/state/state';
import { STATUS_LABELS } from '../project/project-page';

/** /o/:orgId/issues/:issueId — one issue: description, repo, workflow, status. */
@Component({
  selector: 'app-issue-page',
  imports: [RouterLink, DatePipe, Badge, LoadingState, ErrorState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (issue.error()) {
      <app-error-state [error]="$any(issue.error())" (retry)="issue.reload()" />
    } @else if (!issue.hasValue()) {
      <app-loading-state label="Cargando issue…" [rows]="4" />
    } @else {
      @let current = issue.value();
      <nav class="crumbs" aria-label="Ruta">
        <a [routerLink]="['/o', orgId()]">{{
          org.hasValue() ? org.value().name : 'Organización'
        }}</a>
        <span aria-hidden="true">/</span>
        <a [routerLink]="['/o', orgId(), 'p', current.projectId]">Proyecto</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Issue</span>
      </nav>

      <header class="page-header">
        <div>
          <h1 class="issue-title">{{ current.title }}</h1>
          <p class="muted small">
            Abierto por <strong>{{ current.createdBy.username }}</strong> el
            {{ current.createdAt | date: 'medium' }}
          </p>
        </div>
        <div class="actions">
          <app-badge [value]="current.status" />
          <app-badge kind="origin" [value]="current.origin" />
        </div>
      </header>

      <div class="layout">
        <article class="card body">
          <h2 class="visually-hidden">Descripción</h2>
          @if (current.body) {
            <p class="pre">{{ current.body }}</p>
          } @else {
            <p class="muted">Sin descripción.</p>
          }
        </article>

        <aside class="card meta" aria-label="Detalles del issue">
          <dl>
            <dt>Estado</dt>
            <dd>
              @if (canReview()) {
                <label class="visually-hidden" for="status">Cambiar estado</label>
                <select
                  id="status"
                  [disabled]="saving()"
                  (change)="changeStatus($any($event.target).value)"
                >
                  @for (status of statuses; track status) {
                    <option [value]="status" [selected]="status === current.status">
                      {{ labels[status] }}
                    </option>
                  }
                </select>
              } @else {
                <app-badge [value]="current.status" />
              }
              @if (statusError(); as error) {
                <p class="form-error" role="alert">{{ error.message }}</p>
              }
            </dd>
            <dt>Repo</dt>
            <dd>{{ current.repo.fullName }}</dd>
            <dt>Responsable</dt>
            <dd>{{ current.assignee?.username ?? 'Sin asignar' }}</dd>
            <dt>Workflow</dt>
            <dd class="muted">Sin workflow asociado (los runs de GitHub Actions llegan en Q2).</dd>
            <dt>Actualizado</dt>
            <dd>{{ current.updatedAt | date: 'medium' }}</dd>
          </dl>
        </aside>
      </div>
    }
  `,
  styles: `
    .issue-title {
      font-size: clamp(1.5rem, 3vw, 2.1rem);
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 18rem;
      gap: 1.5rem;
      align-items: start;
    }
    @media (width < 52rem) {
      .layout {
        grid-template-columns: 1fr;
      }
    }
    .pre {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      margin: 0;
    }
    dl {
      display: grid;
      gap: 0.35rem;
      margin: 0;
    }
    dt {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--color-text-muted);
      margin-block-start: 0.6rem;
    }
    dd {
      margin: 0;
    }
  `,
})
export class IssuePage {
  readonly orgId = input.required<string>();
  readonly issueId = input.required<string>();
  private readonly issues = inject(IssuesService);

  protected readonly statuses = ISSUE_STATUSES;
  protected readonly labels = STATUS_LABELS;
  protected readonly org = inject(OrganizationsService).get(this.orgId);
  protected readonly issue = this.issues.get(this.orgId, this.issueId);
  protected readonly canReview = computed(() =>
    CAN.review(this.org.hasValue() ? this.org.value().role : undefined),
  );
  protected readonly saving = signal(false);
  protected readonly statusError = signal<ApiError | null>(null);

  protected changeStatus(status: IssueStatus): void {
    this.saving.set(true);
    this.statusError.set(null);
    this.issues.update(this.orgId(), this.issueId(), { status }).subscribe({
      next: (updated) => {
        this.issue.set(updated);
        this.saving.set(false);
      },
      error: (error: ApiError) => {
        this.statusError.set(error);
        this.saving.set(false);
        this.issue.reload();
      },
    });
  }
}
