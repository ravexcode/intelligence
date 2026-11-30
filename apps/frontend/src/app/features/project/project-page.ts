import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ApiError } from '../../core/api/api-error';
import { CAN } from '../../services/api-page';
import {
  ISSUE_STATUSES,
  IssuesService,
  type IssueFilters,
  type IssueStatus,
} from '../../services/issues/issues.service';
import { OrganizationsService } from '../../services/organizations/organizations.service';
import { ProjectsService } from '../../services/projects/projects.service';
import { ReposService } from '../../services/repos/repos.service';
import { Badge } from '../../ui/badge/badge';
import { Modal } from '../../ui/modal/modal';
import { EmptyState, ErrorState, LoadingState } from '../../ui/state/state';

export const STATUS_LABELS: Record<IssueStatus, string> = {
  open: 'Abierto',
  in_progress: 'En progreso',
  in_review: 'En revisión',
  done: 'Hecho',
  closed: 'Cerrado',
};

/** /o/:orgId/p/:projectId — one project, several repos, one view of its issues. */
@Component({
  selector: 'app-project-page',
  imports: [RouterLink, DatePipe, Badge, Modal, LoadingState, ErrorState, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-page.html',
  styleUrl: './project-page.css',
})
export class ProjectPage {
  readonly orgId = input.required<string>();
  readonly projectId = input.required<string>();

  private readonly issuesApi = inject(IssuesService);
  private readonly reposApi = inject(ReposService);
  protected readonly statuses = ISSUE_STATUSES;
  protected readonly statusLabels = STATUS_LABELS;

  protected readonly org = inject(OrganizationsService).get(this.orgId);
  protected readonly members = inject(OrganizationsService).members(this.orgId);
  protected readonly project = inject(ProjectsService).get(this.orgId, this.projectId);
  protected readonly repos = this.reposApi.list(this.orgId, this.projectId);
  protected readonly filters = signal<IssueFilters>({});
  protected readonly issues = this.issuesApi.list(this.orgId, this.projectId, this.filters);

  protected readonly role = computed(() =>
    this.org.hasValue() ? this.org.value().role : undefined,
  );
  protected readonly canWrite = computed(() => CAN.write(this.role()));
  protected readonly hasFilters = computed(() => Object.values(this.filters()).some(Boolean));
  protected readonly repoList = computed(() => (this.repos.hasValue() ? this.repos.value() : []));
  protected readonly memberList = computed(() =>
    this.members.hasValue() ? this.members.value() : [],
  );

  // --- filters ---
  protected setFilter(key: keyof IssueFilters, value: string): void {
    this.filters.update((current) => ({ ...current, [key]: value || undefined }));
  }

  protected clearFilters(): void {
    this.filters.set({});
  }

  // --- create issue ---
  protected readonly creatingIssue = signal(false);
  protected readonly issueDraft = signal({ repoId: '', title: '', body: '', assigneeId: '' });
  protected readonly issueSaving = signal(false);
  protected readonly issueError = signal<ApiError | null>(null);

  protected openIssueForm(): void {
    const firstRepo = this.repoList()[0]?.id ?? '';
    this.issueDraft.set({
      repoId: this.filters().repoId ?? firstRepo,
      title: '',
      body: '',
      assigneeId: '',
    });
    this.issueError.set(null);
    this.creatingIssue.set(true);
  }

  protected patchDraft(key: 'repoId' | 'title' | 'body' | 'assigneeId', value: string): void {
    this.issueDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected createIssue(event: Event): void {
    event.preventDefault();
    const draft = this.issueDraft();
    this.issueSaving.set(true);
    this.issueError.set(null);
    this.issuesApi
      .create(this.orgId(), this.projectId(), {
        repoId: draft.repoId,
        title: draft.title.trim(),
        body: draft.body.trim() || null,
        assigneeId: draft.assigneeId || null,
      })
      .subscribe({
        next: () => {
          this.issueSaving.set(false);
          this.creatingIssue.set(false);
          // Q1 exit gate: the new issue shows up in the list without a page reload.
          this.issues.reload();
          this.project.reload();
        },
        error: (error: ApiError) => {
          this.issueSaving.set(false);
          this.issueError.set(error);
        },
      });
  }

  // --- link repo ---
  protected readonly linkingRepo = signal(false);
  protected readonly repoDraft = signal({ fullName: '', externalId: '', defaultBranch: 'main' });
  protected readonly repoSaving = signal(false);
  protected readonly repoError = signal<ApiError | null>(null);

  protected patchRepo(key: 'fullName' | 'externalId' | 'defaultBranch', value: string): void {
    this.repoDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected linkRepo(event: Event): void {
    event.preventDefault();
    const draft = this.repoDraft();
    this.repoSaving.set(true);
    this.repoError.set(null);
    this.reposApi
      .link(this.orgId(), this.projectId(), {
        fullName: draft.fullName.trim(),
        externalId: draft.externalId.trim(),
        defaultBranch: draft.defaultBranch.trim() || 'main',
      })
      .subscribe({
        next: () => {
          this.repoSaving.set(false);
          this.linkingRepo.set(false);
          this.repoDraft.set({ fullName: '', externalId: '', defaultBranch: 'main' });
          this.repos.reload();
          this.project.reload();
        },
        error: (error: ApiError) => {
          this.repoSaving.set(false);
          this.repoError.set(error);
        },
      });
  }
}
