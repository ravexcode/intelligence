import { useState } from "preact/hooks";
import { useCan, userMessage, type ApiError, type Issue, type IssueSyncStatus, type Member } from "@/core";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  OriginChip,
  Panel,
  Skeleton,
  StatusBadge,
  useToast,
} from "@/design-system";
import { formatDateTime, useDocumentTitle } from "@/shared";
import { useCloseIssue, useIssue, useIssueReady, useIssueReviews, useOrgMembers, useProjectRepos } from "@/issues/api";
import { QueryError, roleNeeded } from "@/issues/components/StateBlocks";
import { IssueHistory } from "@/issues/components/IssueHistory";
import { RequestReviewForm } from "@/issues/components/RequestReviewForm";
import { projectBase, repoLabel, shortId } from "@/issues/format";
import "@/issues/issues.css";

export interface IssueViewProps {
  id?: string;
  issueId?: string;
  path?: string;
}

const SYNC_LABELS: Record<IssueSyncStatus, string> = {
  not_linked: "Sin vincular",
  pending: "Pendiente",
  synced: "Sincronizado",
  failed: "Falló la sincronización",
};

function actionErrorText(err: ApiError, action: "ready" | "close"): string {
  if (err.code === "forbidden") return "Tu rol no permite cambiar el estado de este issue.";
  if (err.code === "review_required")
    return "Para marcarlo como listo hace falta una revisión aprobada por alguien distinto de quien creó el issue.";
  if (err.code === "conflict")
    return action === "ready"
      ? "Solo un issue abierto o en revisión puede marcarse como listo. Actualiza la vista."
      : "El issue cambió. Actualiza la vista e inténtalo de nuevo.";
  return userMessage(err.code);
}

function DateText({ value }: { value: string }) {
  return <time dateTime={value}>{formatDateTime(value)}</time>;
}

function Reviews({ projectId, issue, members }: { projectId: string; issue: Issue; members: Member[] }) {
  const issueId = issue.id;
  const canRequest = useCan("review:request");
  const reviews = useIssueReviews(projectId, issueId);
  let content;
  if (reviews.status === "loading") {
    content = (
      <div aria-busy="true">
        <span class="ds-visually-hidden">Cargando revisiones…</span>
        <Skeleton count={2} width="60%" />
      </div>
    );
  } else if (reviews.status === "error" && reviews.error) {
    content = (
      <QueryError
        headingLevel={3}
        error={reviews.error}
        permission="issue:read"
        what="las revisiones"
        onRetry={reviews.refetch}
      />
    );
  } else if ((reviews.data?.items.length ?? 0) === 0) {
    content = <p class="ds-muted">Aún no se ha pedido ninguna revisión para este issue.</p>;
  } else {
    content = (
      <ul class="iss-links">
        {reviews.data?.items.map((r) => (
          <li key={r.id} class="iss-review">
            <a href={`${projectBase(projectId)}/reviews/${encodeURIComponent(r.id)}?issue=${encodeURIComponent(issueId)}`}>
              Revisión <span class="ds-mono">{shortId(r.id)}</span>
            </a>
            <StatusBadge kind="review" status={r.decision} />
            <OriginChip origin={r.origin} />
            <span class="iss-hint">
              <DateText value={r.createdAt} />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  const requestable =
    (issue.status === "open" || issue.status === "in_review") &&
    reviews.data !== undefined &&
    !reviews.data.items.some((r) => r.decision === "pending");
  return (
    <section class="iss-section" aria-labelledby="iss-reviews">
      <h2 id="iss-reviews">Revisiones</h2>
      {content}
      {requestable &&
        (canRequest ? (
          <RequestReviewForm projectId={projectId} issue={issue} members={members} />
        ) : (
          <p class="iss-hint">Pedir una revisión requiere rol {roleNeeded("review:request")} o superior.</p>
        ))}
      <p class="iss-hint">
        <a href={`${projectBase(projectId)}/reviews`}>Ir a la cola de revisión</a>
      </p>
    </section>
  );
}

function Detail({ projectId, issue }: { projectId: string; issue: Issue }) {
  const toast = useToast();
  const canWrite = useCan("issue:write");
  const ready = useIssueReady(projectId, issue.id);
  const close = useCloseIssue(projectId, issue.id);
  const repos = useProjectRepos(projectId);
  const members = useOrgMembers();
  const [confirmClose, setConfirmClose] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const repo = issue.repoId ? repos.data?.items.find((r) => r.id === issue.repoId) : undefined;
  const login = (userId: string | null) =>
    userId ? (members.data?.items.find((m) => m.id === userId)?.githubLogin ?? null) : null;
  const author = login(issue.createdByUserId);
  const assignee = login(issue.assigneeUserId);
  const canReady = issue.status === "open" || issue.status === "in_review";
  const isClosed = issue.status === "closed";
  const githubUrl =
    repo && issue.providerIssueNumber !== null
      ? `https://github.com/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/issues/${issue.providerIssueNumber}`
      : null;

  async function onReady() {
    setActionError(null);
    try {
      await ready.mutate(undefined);
      toast.show("Issue marcado como listo.");
    } catch (err) {
      setActionError(actionErrorText(err as ApiError, "ready"));
    }
  }

  async function onClose() {
    setActionError(null);
    try {
      await close.mutate(undefined);
      setConfirmClose(false);
      toast.show("Issue cerrado.");
    } catch (err) {
      setConfirmClose(false);
      setActionError(actionErrorText(err as ApiError, "close"));
    }
  }

  const actionsHintId = "issue-actions-hint";

  return (
    <>
      <header class="iss-header">
        <div class="iss-header__text">
          <p class="ds-eyebrow">
            <a href={`${projectBase(projectId)}/issues`}>Issues</a> ·{" "}
            <span class="ds-mono" title={issue.id}>
              {shortId(issue.id)}
            </span>
          </p>
          <h1 id="view-title" tabIndex={-1}>
            {issue.title}
          </h1>
          <div class="iss-badges">
            <StatusBadge kind="issue" status={issue.status} />
            <OriginChip origin={issue.origin} />
          </div>
        </div>
        <div class="iss-header__actions">
          <div class="iss-badges">
            <Button
              variant="primary"
              onClick={onReady}
              loading={ready.status === "pending"}
              disabled={!canWrite || !canReady || close.status === "pending"}
              aria-describedby={actionsHintId}
            >
              Marcar como listo
            </Button>
            <Button
              variant="secondary"
              onClick={() => setConfirmClose(true)}
              disabled={!canWrite || isClosed || ready.status === "pending"}
              aria-describedby={actionsHintId}
            >
              Cerrar issue
            </Button>
          </div>
          <p id={actionsHintId} class="iss-hint">
            {!canWrite
              ? `Cambiar el estado requiere rol ${roleNeeded("issue:write")} o superior.`
              : isClosed
                ? "El issue está cerrado."
                : canReady
                  ? "Listo requiere una revisión aprobada por otra persona."
                  : "El issue ya está listo."}
          </p>
          {actionError && (
            <p class="iss-alert" role="alert">
              {actionError}
            </p>
          )}
        </div>
      </header>

      <div class="iss-grid">
        <div class="iss-section">
          <Panel as="section" aria-labelledby="iss-desc" class="iss-section">
            <h2 id="iss-desc">Descripción</h2>
            {issue.body ? <p class="iss-body">{issue.body}</p> : <p class="ds-muted">Sin descripción.</p>}
          </Panel>

          <Reviews projectId={projectId} issue={issue} members={members.data?.items ?? []} />

          <section class="iss-section" aria-labelledby="iss-workflow">
            <h2 id="iss-workflow">Workflow</h2>
            {issue.repoId ? (
              <p>
                <a href={`${projectBase(projectId)}/workflows?repo=${encodeURIComponent(issue.repoId)}`}>
                  Ver workflows de {repo ? repoLabel(repo) : "su repositorio"}
                </a>
              </p>
            ) : (
              <p class="ds-muted">Este issue no tiene repositorio, así que no tiene workflows asociados.</p>
            )}
            <p class="iss-hint">La API aún no enlaza un run concreto con un issue; se muestran los workflows de su repositorio.</p>
          </section>

          <IssueHistory issueId={issue.id} members={members.data?.items ?? []} />
        </div>

        <Panel as="aside" aria-labelledby="iss-details">
          <h2 id="iss-details" class="ds-visually-hidden">
            Detalles
          </h2>
          <dl class="iss-meta">
            <dt>Repositorio</dt>
            <dd>{issue.repoId ? (repo ? repoLabel(repo) : <span class="ds-mono">{shortId(issue.repoId)}</span>) : "Sin repositorio"}</dd>
            <dt>Responsable</dt>
            <dd>{issue.assigneeUserId ? (assignee ?? <span class="ds-mono">{shortId(issue.assigneeUserId)}</span>) : "Sin asignar"}</dd>
            <dt>Autor</dt>
            <dd>{author ?? <span class="ds-mono">{shortId(issue.createdByUserId)}</span>}</dd>
            <dt>Creado</dt>
            <dd>
              <DateText value={issue.createdAt} />
            </dd>
            <dt>Actualizado</dt>
            <dd>
              <DateText value={issue.updatedAt} />
            </dd>
            <dt>GitHub</dt>
            <dd>
              {githubUrl ? (
                <a href={githubUrl} target="_blank" rel="noopener noreferrer">
                  Issue <span class="ds-mono">#{issue.providerIssueNumber}</span>
                  <span class="ds-visually-hidden"> (se abre en una pestaña nueva)</span>
                </a>
              ) : (
                SYNC_LABELS[issue.syncStatus]
              )}
            </dd>
            <dt>ID</dt>
            <dd>
              <code class="ds-mono">{issue.id}</code>
            </dd>
          </dl>
        </Panel>
      </div>

      <ConfirmDialog
        open={confirmClose}
        title="¿Cerrar este issue?"
        consequence="Dejará de contar como abierto y ya no podrá marcarse como listo. La API no permite reabrirlo."
        confirmLabel="Cerrar issue"
        onConfirm={onClose}
        onCancel={() => setConfirmClose(false)}
        loading={close.status === "pending"}
      />
    </>
  );
}

export function IssueView({ id: projectId = "", issueId = "" }: IssueViewProps) {
  const issue = useIssue(projectId, issueId);
  useDocumentTitle(issue.data?.title ?? "Issue");

  if (issue.data) {
    return (
      <section class="iss-view" aria-labelledby="view-title">
        <Detail projectId={projectId} issue={issue.data} />
      </section>
    );
  }

  const notFound = issue.error?.code === "not_found";
  return (
    <section class="iss-view" aria-labelledby="view-title">
      <header class="iss-header">
        <div class="iss-header__text">
          <p class="ds-eyebrow">
            <a href={`${projectBase(projectId)}/issues`}>Issues</a>
          </p>
          <h1 id="view-title" tabIndex={-1}>
            {notFound ? "Issue no encontrado" : "Issue"}
          </h1>
        </div>
      </header>
      {issue.status === "error" && issue.error ? (
        <QueryError
          error={issue.error}
          permission="issue:read"
          what="este issue"
          onRetry={issue.refetch}
          notFound={
            <EmptyState
              message="Este issue no existe en el proyecto o no tienes acceso a él."
              action={<a href={`${projectBase(projectId)}/issues`}>Volver a issues</a>}
            />
          }
        />
      ) : (
        <div aria-busy="true">
          <p class="ds-visually-hidden" role="status">
            Cargando issue…
          </p>
          <Skeleton width="60%" height="2.5rem" shape="block" />
          <Skeleton count={6} />
        </div>
      )}
    </section>
  );
}
