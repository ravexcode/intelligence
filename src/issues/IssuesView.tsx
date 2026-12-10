import { useEffect, useMemo, useState } from "preact/hooks";
import { ISSUE_STATUSES, navigate, useCan, userMessage, type Issue, type IssueStatus } from "@/core";
import {
  Button,
  EmptyState,
  ErrorBlock,
  OriginChip,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
  Table,
  resolveStatus,
  type TableColumn,
  useToast,
} from "@/design-system";
import { formatDate, formatDateTime, useDocumentTitle, useQueryParams, VirtualList } from "@/shared";
import {
  NONE,
  STATUS_ALL,
  filterIssues,
  useIssues,
  useOrgMembers,
  useProjectRepos,
  type IssueStatusFilter,
} from "@/issues/api";
import { CreateIssueForm } from "@/issues/components/CreateIssueForm";
import { issueHref, projectBase, repoLabel, shortId } from "@/issues/format";
import { QueryError, roleNeeded } from "@/issues/components/StateBlocks";
import { loadFilters, sameFilters, saveFilters } from "@/issues/saved-filters";
import { registerIssueStore } from "@/issues/store";
import "@/issues/issues.css";

/** From this many visible rows the list is windowed. */
export const VIRTUALIZE_FROM = 200;
const ROW_HEIGHT = 56;

export interface IssuesViewProps {
  id?: string;
  path?: string;
}

function parseStatus(v: string | undefined): IssueStatusFilter {
  return v && (ISSUE_STATUSES as readonly string[]).includes(v) ? (v as IssueStatus) : STATUS_ALL;
}

export function IssuesView({ id: projectId = "" }: IssuesViewProps) {
  useDocumentTitle("Issues");
  registerIssueStore();
  const [params, setParams] = useQueryParams();
  const status = parseStatus(params.status);
  const repo = params.repo ?? "";
  const assignee = params.assignee ?? "";
  const q = params.q ?? "";
  const creating = params.crear === "1";

  const canWrite = useCan("issue:write");
  const list = useIssues(projectId, status);
  const repos = useProjectRepos(projectId);
  const members = useOrgMembers();

  const repoItems = repos.data?.items ?? [];
  const memberItems = members.data?.items ?? [];
  const repoNames = useMemo(() => new Map(repoItems.map((r) => [r.id, repoLabel(r)])), [repoItems]);
  const logins = useMemo(() => new Map(memberItems.map((m) => [m.id, m.githubLogin])), [memberItems]);

  const visible = useMemo(() => filterIssues(list.items, { repo, assignee, q }), [list.items, repo, assignee, q]);
  const clientFiltered = Boolean(repo || assignee || q.trim());
  const anyFilter = clientFiltered || status !== STATUS_ALL;

  // A shared link with ?crear=1 for someone who cannot create just drops the flag.
  useEffect(() => {
    if (creating && !canWrite) setParams({ crear: null });
  }, [creating, canWrite]);

  const openCreate = () => setParams({ crear: 1 }, { replace: false });
  const closeCreate = () => setParams({ crear: null });
  const toast = useToast();
  const [saved, setSaved] = useState(() => loadFilters(projectId));
  const current = { status: status === STATUS_ALL ? "" : status, repo, assignee, q: q.trim() };
  const onSaveFilters = () => {
    if (!saveFilters(projectId, current)) {
      toast.show("El navegador no permite guardar filtros.", { kind: "error" });
      return;
    }
    setSaved(current);
    toast.show("Filtros guardados para este proyecto.");
  };
  const clearFilters = () => setParams({ status: null, repo: null, assignee: null, q: null });

  const createHintId = "create-issue-hint";
  const createButton = (
    <Button
      variant="primary"
      onClick={openCreate}
      disabled={!canWrite}
      aria-describedby={canWrite ? undefined : createHintId}
    >
      Crear issue
    </Button>
  );

  const columns: TableColumn<Issue>[] = [
    {
      key: "title",
      header: "Título",
      rowHeader: true,
      render: (i) => (
        <a class="iss-title-link" href={issueHref(projectId, i.id)} tabIndex={-1}>
          {i.title}
        </a>
      ),
    },
    { key: "status", header: "Estado", render: (i) => <StatusBadge kind="issue" status={i.status} /> },
    { key: "origin", header: "Origen", render: (i) => <OriginChip origin={i.origin} /> },
    { key: "repo", header: "Repositorio", render: (i) => (i.repoId ? (repoNames.get(i.repoId) ?? "Repositorio") : "—") },
    {
      key: "assignee",
      header: "Responsable",
      render: (i) => (i.assigneeUserId ? (logins.get(i.assigneeUserId) ?? "Miembro") : "Sin asignar"),
    },
    {
      key: "createdAt",
      header: "Creado",
      render: (i) => (
        <time dateTime={i.createdAt} title={formatDateTime(i.createdAt)}>
          {formatDate(i.createdAt)}
        </time>
      ),
    },
    {
      key: "id",
      header: "ID",
      mono: true,
      render: (i) => (
        <span class="iss-id" title={i.id}>
          {shortId(i.id)}
        </span>
      ),
    },
  ];

  const statusOptions = [
    { value: STATUS_ALL, label: "Todos" },
    ...ISSUE_STATUSES.map((s) => ({ value: s, label: resolveStatus({ kind: "issue", status: s }).label })),
  ];
  const repoOptions = [
    { value: "", label: "Todos" },
    { value: NONE, label: "Sin repositorio" },
    ...repoItems.map((r) => ({ value: r.id, label: repoLabel(r) })),
  ];
  const assigneeOptions = [
    { value: "", label: "Todos" },
    { value: NONE, label: "Sin asignar" },
    ...memberItems.map((m) => ({ value: m.id, label: m.githubLogin })),
  ];

  function renderList() {
    if (list.status === "loading") {
      return (
        <div aria-busy="true">
          <p class="ds-visually-hidden" role="status">
            Cargando issues…
          </p>
          <Skeleton shape="row" count={8} />
        </div>
      );
    }
    if (list.status === "error" && list.error) {
      return (
        <QueryError
          error={list.error}
          permission="issue:read"
          what="los issues de este proyecto"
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
    if (list.items.length === 0 && !list.hasMore) {
      if (anyFilter) {
        return (
          <EmptyState
            message="Ningún issue coincide con estos filtros."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Quitar filtros
              </Button>
            }
          />
        );
      }
      return (
        <EmptyState
          title="Aún no hay issues"
          message="Este proyecto no tiene issues. Crea el primero para empezar a trabajar."
          action={canWrite ? createButton : <p class="iss-hint">Crear issues requiere rol {roleNeeded("issue:write")} o superior.</p>}
        />
      );
    }

    return (
      <>
        <p class="iss-count" role="status">
          {clientFiltered
            ? `${visible.length} de ${list.loadedCount} cargados`
            : `${list.loadedCount} cargados`}
          {list.hasMore ? " · hay más en el servidor" : ""}
          {clientFiltered ? ". Repositorio, responsable y búsqueda filtran solo lo cargado." : ""}
        </p>
        {visible.length === 0 ? (
          <EmptyState
            message={
              list.hasMore
                ? "Ningún issue cargado coincide. Carga más para seguir buscando."
                : "Ningún issue coincide con estos filtros."
            }
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Quitar filtros
              </Button>
            }
          />
        ) : visible.length >= VIRTUALIZE_FROM ? (
          <VirtualList
            class="iss-vlist"
            ariaLabel="Issues"
            items={visible}
            itemHeight={ROW_HEIGHT}
            height={ROW_HEIGHT * 10}
            getKey={(i) => i.id}
            renderItem={(i) => (
              <div class="iss-vrow">
                <a class="iss-title-link" href={issueHref(projectId, i.id)}>
                  {i.title}
                </a>
                <StatusBadge kind="issue" status={i.status} />
                <OriginChip origin={i.origin} />
                <span class="iss-id ds-mono" title={i.id}>
                  {shortId(i.id)}
                </span>
              </div>
            )}
          />
        ) : (
          <Table
            caption="Issues del proyecto"
            captionHidden
            columns={columns}
            rows={visible}
            getRowKey={(i) => i.id}
            keyboardNavigation
            onRowActivate={(i) => navigate(issueHref(projectId, i.id))}
          />
        )}
        <div class="iss-list-footer">
          {list.hasMore && (
            <Button variant="secondary" onClick={list.loadMore} loading={list.loadingMore}>
              Cargar más
            </Button>
          )}
          {list.loadMoreError && (
            <ErrorBlock
              headingLevel={3}
              title="No pudimos cargar más issues"
              message={userMessage(list.loadMoreError.code)}
              requestId={list.loadMoreError.requestId}
              onRetry={list.loadMore}
            />
          )}
        </div>
      </>
    );
  }

  return (
    <section class="iss-view" aria-labelledby="view-title">
      <header class="iss-header">
        <div class="iss-header__text">
          <p class="ds-eyebrow">
            <a href={projectBase(projectId)}>Proyecto</a>
          </p>
          <h1 id="view-title" tabIndex={-1}>
            Issues
          </h1>
        </div>
        <div class="iss-header__actions">
          {createButton}
          {!canWrite && (
            <p id={createHintId} class="iss-hint">
              Crear issues requiere rol {roleNeeded("issue:write")} o superior.
            </p>
          )}
        </div>
      </header>

      <form class="iss-filters" role="search" aria-label="Filtrar issues" onSubmit={(e) => e.preventDefault()}>
        <Select
          label="Estado"
          options={statusOptions}
          value={status}
          onChange={(e) => {
            const v = e.currentTarget.value;
            setParams({ status: v === STATUS_ALL ? null : v });
          }}
        />
        <Select
          label="Repositorio"
          options={repoOptions}
          value={repo}
          onChange={(e) => setParams({ repo: e.currentTarget.value })}
        />
        <Select
          label="Responsable"
          options={assigneeOptions}
          value={assignee}
          onChange={(e) => setParams({ assignee: e.currentTarget.value })}
        />
        <SearchInput
          label="Buscar"
          placeholder="Título o ID"
          value={q}
          onInput={(e) => setParams({ q: e.currentTarget.value })}
        />
      </form>
      {(anyFilter || saved) && (
        <div class="iss-badges">
          {anyFilter && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Quitar filtros
            </Button>
          )}
          {anyFilter && !(saved && sameFilters(saved, current)) && (
            <Button variant="ghost" size="sm" onClick={onSaveFilters}>
              Guardar filtros
            </Button>
          )}
          {saved && !sameFilters(saved, current) && (
            <Button variant="ghost" size="sm" onClick={() => setParams({ ...saved })}>
              Aplicar filtros guardados
            </Button>
          )}
        </div>
      )}

      {renderList()}

      {canWrite && (
        <CreateIssueForm
          projectId={projectId}
          open={creating}
          onClose={closeCreate}
          onCreated={closeCreate}
          repos={repoItems}
          members={memberItems}
        />
      )}
    </section>
  );
}
