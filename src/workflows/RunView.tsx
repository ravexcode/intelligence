import { Button, EmptyState, OriginChip, Panel, StatusBadge } from "@/design-system";
import type { WorkflowRun } from "@/core";
import { useOrgMembers, useProjectRepos } from "@/issues/api";
import { formatDateTime, formatDuration, shortId, useDocumentTitle, useQueryParams } from "@/shared";
import { Loading, QueryError, ViewHeader } from "@/shared/view";
import { useRun, useWorkflow } from "@/workflows/api";

/** `/projects/:id/workflows/:runId?workflow=`: result and duration of one run. */
export function RunView({ id: projectId = "", runId = "" }: { id?: string; runId?: string; path?: string }) {
  const [params] = useQueryParams();
  const run = useRun(projectId, runId, params.workflow || null);
  const workflow = useWorkflow(projectId, run.data?.workflowId ?? null);
  const name = workflow.data?.name ?? "Run";
  useDocumentTitle(run.data ? `${name} · run` : "Run");
  const listHref = `/projects/${encodeURIComponent(projectId)}/workflows`;
  const parent = { href: run.data ? `${listHref}?workflow=${encodeURIComponent(run.data.workflowId)}` : listHref, label: "Workflows" };

  if (run.data) {
    return (
      <section class="vw" aria-labelledby="view-title">
        <ViewHeader
          title={name}
          parent={parent}
          badges={
            <>
              <StatusBadge kind="workflow" status={run.data.status} conclusion={run.data.conclusion} />
              <OriginChip origin={run.data.origin} />
            </>
          }
          actions={
            <Button variant="secondary" onClick={run.refetch} loading={run.isFetching}>
              Actualizar estado
            </Button>
          }
        />
        <Detail projectId={projectId} run={run.data} repoId={workflow.data?.repoId} path={workflow.data?.path} />
      </section>
    );
  }
  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader title={run.error?.code === "not_found" ? "Run no encontrado" : "Run"} parent={parent} />
      {run.status === "error" && run.error ? (
        <QueryError
          error={run.error}
          permission="workflow:read"
          what="este run"
          onRetry={run.refetch}
          notFound={
            <EmptyState message="Este run no existe en el proyecto o no tienes acceso a él." action={<a href={listHref}>Volver a workflows</a>} />
          }
        />
      ) : (
        <Loading text="Cargando run…" />
      )}
    </section>
  );
}

function Detail({ projectId, run, repoId, path }: { projectId: string; run: WorkflowRun; repoId?: string; path?: string }) {
  const repos = useProjectRepos(projectId);
  const members = useOrgMembers();
  const repo = repos.data?.items.find((r) => r.id === repoId);
  const login = members.data?.items.find((m) => m.id === run.triggeredByUserId)?.githubLogin;
  const githubUrl =
    repo && run.providerRunId !== null
      ? `https://github.com/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/actions/runs/${run.providerRunId}`
      : null;
  const date = (v: string | null) => (v ? <time dateTime={v}>{formatDateTime(v)}</time> : "—");

  return (
    <div class="vw-grid">
      <Panel as="section" class="vw-section" aria-labelledby="run-steps">
        <h2 id="run-steps">Pasos y registros</h2>
        {githubUrl ? (
          <>
            <p>GitHub conserva los pasos y los registros de este run. Intelligence guarda su estado, resultado y duración.</p>
            <p>
              <a href={githubUrl} target="_blank" rel="noopener noreferrer">
                Ver el run en GitHub<span class="ds-visually-hidden"> (se abre en una pestaña nueva)</span>
              </a>
            </p>
          </>
        ) : (
          <p>
            {run.status === "completed"
              ? "Este run no llegó a crearse en GitHub, así que no tiene pasos ni registros."
              : "El enlace a GitHub aparecerá cuando GitHub cree el run."}
          </p>
        )}
      </Panel>
      <Panel as="aside" aria-labelledby="run-details">
        <h2 id="run-details" class="ds-visually-hidden">
          Detalles
        </h2>
        <dl class="vw-meta">
          <dt>Duración</dt>
          <dd class="ds-mono">{formatDuration(run.durationMs) || "—"}</dd>
          <dt>Repositorio</dt>
          <dd>{repo ? `${repo.owner}/${repo.name}` : "—"}</dd>
          <dt>Archivo</dt>
          <dd class="ds-mono">{path ?? "—"}</dd>
          <dt>Lanzado por</dt>
          <dd>{run.triggeredByUserId ? (login ?? <span class="ds-mono">{shortId(run.triggeredByUserId)}</span>) : "GitHub"}</dd>
          <dt>Creado</dt>
          <dd>{date(run.createdAt)}</dd>
          <dt>Inicio</dt>
          <dd>{date(run.startedAt)}</dd>
          <dt>Fin</dt>
          <dd>{date(run.completedAt)}</dd>
          <dt>ID</dt>
          <dd>
            <code class="ds-mono">{run.id}</code>
          </dd>
        </dl>
      </Panel>
    </div>
  );
}
