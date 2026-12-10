import { useMemo, useState } from "preact/hooks";
import { navigate, useCan, userMessage, type ApiError, type Repo, type Workflow, type WorkflowRun } from "@/core";
import { Button, EmptyState, OriginChip, Panel, Select, StatusBadge, Table, useToast, type TableColumn } from "@/design-system";
import { useProjectRepos } from "@/issues/api";
import { formatDuration, shortId, useDocumentTitle, useQueryParams, VirtualList } from "@/shared";
import { Loading, LoadMore, QueryError, roleNeeded, TimeAgo, ViewHeader, VIRTUALIZE_FROM } from "@/shared/view";
import { runHref, useLatestRun, useRuns, useSyncWorkflows, useWorkflows } from "@/workflows/api";
import { RunWorkflowForm } from "@/workflows/components/RunWorkflowForm";

const repoName = (r: Repo) => `${r.owner}/${r.name}`;

/** `/projects/:id/workflows`: workflows of every repo and the runs of the selected one. */
export function WorkflowsView({ id: projectId = "" }: { id?: string; path?: string }) {
  useDocumentTitle("Workflows");
  const [params, setParams] = useQueryParams();
  const repoId = params.repo ?? "";
  const canSync = useCan("repo:manage");
  const toast = useToast();
  const repos = useProjectRepos(projectId);
  const list = useWorkflows(projectId, repoId);
  const sync = useSyncWorkflows(projectId);
  const [syncError, setSyncError] = useState<string | null>(null);

  const repoItems = repos.data?.items ?? [];
  const reposById = useMemo(() => new Map(repoItems.map((r) => [r.id, r])), [repoItems]);
  // Syncing is per repo: the filtered one, or the only one there is.
  const syncRepo = reposById.get(repoId) ?? (repoItems.length === 1 ? repoItems[0] : undefined);
  const selected = list.items.find((w) => w.id === params.workflow) ?? list.items[0];

  async function onSync() {
    if (!syncRepo) return;
    setSyncError(null);
    try {
      const { items } = await sync.mutate(syncRepo.id);
      toast.show(`${items.length} ${items.length === 1 ? "workflow sincronizado" : "workflows sincronizados"} de ${repoName(syncRepo)}.`);
    } catch (err) {
      setSyncError(userMessage((err as ApiError).code));
    }
  }

  const columns: TableColumn<Workflow>[] = [
    {
      key: "name",
      header: "Workflow",
      rowHeader: true,
      render: (w) => (
        <Button size="sm" variant={w.id === selected?.id ? "secondary" : "ghost"} aria-pressed={w.id === selected?.id} onClick={() => setParams({ workflow: w.id })}>
          {w.name}
        </Button>
      ),
    },
    {
      key: "repo",
      header: "Repositorio",
      render: (w) => {
        const r = reposById.get(w.repoId);
        return r ? repoName(r) : "Repositorio";
      },
    },
    { key: "path", header: "Archivo", mono: true },
    { key: "latest", header: "Último run", render: (w) => <LatestRun projectId={projectId} workflowId={w.id} /> },
  ];

  function renderList() {
    if (list.status === "loading") return <Loading text="Cargando workflows…" />;
    if (list.status === "error" && list.error) {
      return (
        <QueryError
          error={list.error}
          permission="workflow:read"
          what="los workflows"
          onRetry={list.refetch}
          notFound={
            <EmptyState
              title="Proyecto no encontrado"
              message="El proyecto no existe o no tienes acceso a él."
              action={<a href="/projects">Ir a proyectos</a>}
            />
          }
        />
      );
    }
    if (list.items.length === 0) {
      if (repoId) {
        return (
          <EmptyState
            message="Este repositorio no tiene workflows sincronizados."
            action={
              <Button variant="secondary" onClick={() => setParams({ repo: null })}>
                Ver todos los repositorios
              </Button>
            }
          />
        );
      }
      return (
        <EmptyState
          title="Aún no hay workflows"
          message={
            repos.data && repoItems.length === 0
              ? "Conecta un repositorio al proyecto para traer sus workflows de GitHub."
              : "Elige un repositorio y sincroniza sus workflows desde GitHub."
          }
          action={<a href={`/projects/${encodeURIComponent(projectId)}`}>Ver repositorios</a>}
        />
      );
    }
    return (
      <>
        <Table caption="Workflows del proyecto" captionHidden columns={columns} rows={list.items} getRowKey={(w) => w.id} />
        <LoadMore list={list} what="más workflows" />
        {selected && <Runs key={selected.id} projectId={projectId} workflow={selected} repo={reposById.get(selected.repoId)} />}
      </>
    );
  }

  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader
        title="Workflows"
        parent={{ href: `/projects/${encodeURIComponent(projectId)}`, label: "Proyecto" }}
        actions={
          <>
            <Button variant="secondary" onClick={onSync} loading={sync.status === "pending"} disabled={!canSync || !syncRepo} aria-describedby="sync-hint">
              Sincronizar desde GitHub
            </Button>
            <p id="sync-hint" class="vw-hint">
              {!canSync
                ? `Sincronizar requiere rol ${roleNeeded("repo:manage")} o superior.`
                : syncRepo
                  ? `Trae los workflows de ${repoName(syncRepo)}.`
                  : "Elige un repositorio para sincronizar."}
            </p>
            {syncError && (
              <p class="vw-alert" role="alert">
                {syncError}
              </p>
            )}
          </>
        }
      />
      <div class="vw-filters">
        <Select
          label="Repositorio"
          options={[{ value: "", label: "Todos" }, ...repoItems.map((r) => ({ value: r.id, label: repoName(r) }))]}
          value={repoId}
          onChange={(e) => setParams({ repo: e.currentTarget.value, workflow: null })}
        />
      </div>
      {renderList()}
    </section>
  );
}

function LatestRun({ projectId, workflowId }: { projectId: string; workflowId: string }) {
  const latest = useLatestRun(projectId, workflowId);
  if (latest.status === "loading") return <span class="vw-hint">Cargando…</span>;
  if (latest.status === "error") return <span class="vw-hint">No disponible</span>;
  if (!latest.data) return <span class="vw-hint">Sin runs</span>;
  const run = latest.data;
  return (
    <a class="vw-row" href={runHref(projectId, run)}>
      <StatusBadge kind="workflow" status={run.status} conclusion={run.conclusion} />
      <TimeAgo value={run.createdAt} />
    </a>
  );
}

function Runs({ projectId, workflow, repo }: { projectId: string; workflow: Workflow; repo: Repo | undefined }) {
  const runs = useRuns(projectId, workflow.id);
  const canRun = useCan("workflow:run");
  const titleId = `runs-${workflow.id}`;

  const columns: TableColumn<WorkflowRun>[] = [
    {
      key: "id",
      header: "Run",
      mono: true,
      rowHeader: true,
      render: (r) => (
        <a class="vw-link" href={runHref(projectId, r)} tabIndex={-1} title={r.id}>
          {r.providerRunId ?? shortId(r.id)}
        </a>
      ),
    },
    { key: "status", header: "Estado", render: (r) => <StatusBadge kind="workflow" status={r.status} conclusion={r.conclusion} /> },
    { key: "duration", header: "Duración", numeric: true, render: (r) => formatDuration(r.durationMs) || "—" },
    { key: "origin", header: "Origen", render: (r) => <OriginChip origin={r.origin} /> },
    { key: "createdAt", header: "Creado", render: (r) => <TimeAgo value={r.createdAt} /> },
  ];

  let content;
  if (runs.status === "loading") content = <Loading text="Cargando runs…" rows={4} />;
  else if (runs.status === "error" && runs.error) {
    content = <QueryError headingLevel={3} error={runs.error} permission="workflow:read" what="los runs" onRetry={runs.refetch} />;
  } else if (runs.items.length === 0) content = <p class="ds-muted">Este workflow aún no tiene runs registrados.</p>;
  else {
    content = (
      <>
        {runs.items.length >= VIRTUALIZE_FROM ? (
          <VirtualList
            class="vw-vlist"
            ariaLabel={`Runs de ${workflow.name}`}
            items={runs.items}
            itemHeight={56}
            height={560}
            getKey={(r) => r.id}
            renderItem={(r) => (
              <div class="vw-entry vw-entry--fixed">
                <a class="vw-link vw-grow ds-mono" href={runHref(projectId, r)}>
                  {r.providerRunId ?? shortId(r.id)}
                </a>
                <StatusBadge kind="workflow" status={r.status} conclusion={r.conclusion} />
                <span class="ds-mono">{formatDuration(r.durationMs) || "—"}</span>
                <OriginChip origin={r.origin} />
              </div>
            )}
          />
        ) : (
          <Table
            caption={`Runs de ${workflow.name}`}
            captionHidden
            columns={columns}
            rows={runs.items}
            getRowKey={(r) => r.id}
            keyboardNavigation
            onRowActivate={(r) => navigate(runHref(projectId, r))}
          />
        )}
        <LoadMore list={runs} what="más runs" />
      </>
    );
  }

  return (
    <Panel as="section" class="vw-section" aria-labelledby={titleId}>
      <header class="vw-header">
        <div class="vw-header__text">
          <h2 id={titleId}>Runs de {workflow.name}</h2>
          {repo && <p class="vw-hint">{repoName(repo)}</p>}
        </div>
        <Button variant="ghost" size="sm" onClick={runs.refetch}>
          Actualizar runs
        </Button>
      </header>
      {canRun ? (
        <RunWorkflowForm projectId={projectId} workflow={workflow} defaultBranch={repo?.defaultBranch} />
      ) : (
        <p class="vw-hint">Ejecutar workflows requiere rol {roleNeeded("workflow:run")} o superior.</p>
      )}
      {content}
    </Panel>
  );
}
