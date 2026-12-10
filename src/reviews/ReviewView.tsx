import type { QueryResult, Review } from "@/core";
import { Button, EmptyState, OriginChip, Panel, StatusBadge } from "@/design-system";
import { useIssue, useOrgMembers, useProjectRepos } from "@/issues/api";
import { formatDateTime, formatDuration, shortId, useDocumentTitle, useQueryParams } from "@/shared";
import { Loading, QueryError, TimeAgo, ViewHeader } from "@/shared/view";
import { useRepoChecks, useReview, type Checks } from "@/reviews/api";
import { DecisionForm } from "@/reviews/components/DecisionForm";

const enc = encodeURIComponent;

/** `/projects/:id/reviews/:reviewId?issue=`: merge gate. State first, decision last. */
export function ReviewView({ id: projectId = "", reviewId = "" }: { id?: string; reviewId?: string; path?: string }) {
  useDocumentTitle("Puerta de merge");
  const [params] = useQueryParams();
  const review = useReview(projectId, reviewId, params.issue || null);
  const queueHref = `/projects/${enc(projectId)}/reviews`;

  if (review.data) return <Gate projectId={projectId} review={review.data} queueHref={queueHref} />;
  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader
        title={review.error?.code === "not_found" ? "Revisión no encontrada" : "Puerta de merge"}
        parent={{ href: queueHref, label: "Revisiones" }}
      />
      {review.status === "error" && review.error ? (
        <QueryError
          error={review.error}
          permission="issue:read"
          what="esta revisión"
          onRetry={review.refetch}
          notFound={
            <EmptyState
              message="Esta revisión no existe en el proyecto, no tienes acceso a ella o su issue ya salió de revisión. Puedes abrirla desde su issue."
              action={<a href={queueHref}>Volver a revisiones</a>}
            />
          }
        />
      ) : (
        <Loading text="Cargando revisión…" />
      )}
    </section>
  );
}

function Gate({ projectId, review, queueHref }: { projectId: string; review: Review; queueHref: string }) {
  const base = `/projects/${enc(projectId)}`;
  const issue = useIssue(projectId, review.issueId);
  const repos = useProjectRepos(projectId);
  const members = useOrgMembers();
  const repoId = issue.data?.repoId ?? null;
  const checks = useRepoChecks(projectId, repoId);
  const repo = repos.data?.items.find((r) => r.id === repoId);
  const login = (id: string | null) => (id ? (members.data?.items.find((m) => m.id === id)?.githubLogin ?? null) : null);
  const person = (id: string) => login(id) ?? <span class="ds-mono">{shortId(id)}</span>;
  const issueHref = `${base}/issues/${enc(review.issueId)}`;
  const decided = review.decision !== "pending";

  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader
        title={issue.data?.title ?? "Puerta de merge"}
        parent={{ href: queueHref, label: "Revisiones" }}
        badges={
          <>
            <StatusBadge kind="review" status={review.decision} />
            <OriginChip origin={review.origin} />
          </>
        }
      />
      <div class="vw-grid">
        <div class="vw-section">
          <Panel as="section" class="vw-section" aria-labelledby="gate-change">
            <h2 id="gate-change">Cambio</h2>
            {issue.status === "loading" ? (
              <Loading text="Cargando issue…" rows={2} />
            ) : issue.error ? (
              <QueryError headingLevel={3} error={issue.error} permission="issue:read" what="el issue" onRetry={issue.refetch} />
            ) : (
              <p class="vw-text">{issue.data?.body || "El issue no tiene descripción."}</p>
            )}
            <p>
              <a href={issueHref}>Ver el issue</a>
              {repo && (
                <>
                  {" · "}
                  <a href={`https://github.com/${enc(repo.owner)}/${enc(repo.name)}/pulls`} target="_blank" rel="noopener noreferrer">
                    Pull requests en GitHub<span class="ds-visually-hidden"> (se abre en una pestaña nueva)</span>
                  </a>
                </>
              )}
            </p>
            <p class="vw-hint">La API no entrega el diff. Revísalo en GitHub antes de decidir.</p>
          </Panel>

          <Panel as="section" class="vw-section" aria-labelledby="gate-checks">
            <h2 id="gate-checks">Checks</h2>
            {issue.data && !repoId ? (
              <p class="ds-muted">Este issue no tiene repositorio, así que no tiene checks.</p>
            ) : (
              <ChecksList projectId={projectId} checks={checks} />
            )}
          </Panel>

          <Panel as="section" class="vw-section" aria-labelledby="gate-comments">
            <h2 id="gate-comments">{decided ? "Comentario de la revisión" : "Comentario de la solicitud"}</h2>
            {review.comment ? <p class="vw-text">{review.comment}</p> : <p class="ds-muted">Sin comentario.</p>}
          </Panel>

          <Panel as="section" class="vw-section" aria-labelledby="gate-decision">
            <h2 id="gate-decision">Decisión</h2>
            {decided ? (
              <>
                <p>
                  {review.decision === "approved" ? "Aprobada" : "Cambios solicitados"}
                  {review.reviewerUserId && <> por {person(review.reviewerUserId)}</>}
                  {review.decidedAt && (
                    <>
                      {" · "}
                      <TimeAgo value={review.decidedAt} />
                    </>
                  )}
                </p>
                {review.decision === "approved" && issue.data?.status === "in_review" && (
                  <div>
                    <Button variant="primary" href={issueHref}>
                      Ir al issue para marcarlo como listo
                    </Button>
                  </div>
                )}
              </>
            ) : issue.data ? (
              <DecisionForm
                projectId={projectId}
                review={review}
                issue={issue.data}
                checks={repoId ? checks : null}
                reviewerLogin={login(review.reviewerUserId)}
              />
            ) : (
              <p class="vw-hint">La decisión se habilita cuando el issue termina de cargar.</p>
            )}
          </Panel>
        </div>

        <Panel as="aside" aria-labelledby="gate-details">
          <h2 id="gate-details" class="ds-visually-hidden">
            Detalles
          </h2>
          <dl class="vw-meta">
            <dt>Issue</dt>
            <dd>{issue.data ? <StatusBadge kind="issue" status={issue.data.status} /> : "—"}</dd>
            <dt>Repositorio</dt>
            <dd>{repo ? `${repo.owner}/${repo.name}` : "—"}</dd>
            <dt>Autor</dt>
            <dd>{issue.data ? person(issue.data.createdByUserId) : "—"}</dd>
            <dt>Pedida por</dt>
            <dd>{person(review.requestedByUserId)}</dd>
            <dt>Decide</dt>
            <dd>{review.reviewerUserId ? person(review.reviewerUserId) : "Reviewer u Owner distinto del autor"}</dd>
            <dt>Pedida</dt>
            <dd>
              <time dateTime={review.createdAt}>{formatDateTime(review.createdAt)}</time>
            </dd>
            <dt>ID</dt>
            <dd>
              <code class="ds-mono">{review.id}</code>
            </dd>
          </dl>
        </Panel>
      </div>
    </section>
  );
}

function ChecksList({ projectId, checks }: { projectId: string; checks: QueryResult<Checks> }) {
  if (checks.status === "error" && checks.error) {
    return <QueryError headingLevel={3} error={checks.error} permission="workflow:read" what="los checks" onRetry={checks.refetch} />;
  }
  if (!checks.data) return <Loading text="Cargando checks…" rows={2} />;
  return (
    <>
      {checks.data.items.length === 0 ? (
        <p class="ds-muted">El repositorio no tiene workflows sincronizados.</p>
      ) : (
        <ul class="vw-list" aria-label="Checks">
          {checks.data.items.map(({ workflow, run }) => (
            <li key={workflow.id}>
              <span class="vw-grow">
                {run ? (
                  <a href={`/projects/${enc(projectId)}/workflows/${enc(run.id)}?workflow=${enc(workflow.id)}`}>{workflow.name}</a>
                ) : (
                  workflow.name
                )}
              </span>
              {run ? <StatusBadge kind="workflow" status={run.status} conclusion={run.conclusion} /> : <span class="vw-hint">Sin runs</span>}
              {run && <span class="ds-mono">{formatDuration(run.durationMs) || "—"}</span>}
            </li>
          ))}
        </ul>
      )}
      <p class="vw-hint">
        Último run de cada workflow del repositorio{checks.data.hasMore ? " (los más recientes)" : ""}. La API no indica a qué cambio pertenece cada run.
      </p>
      <div>
        <Button variant="ghost" size="sm" onClick={checks.refetch} loading={checks.isFetching}>
          Actualizar checks
        </Button>
      </div>
    </>
  );
}
