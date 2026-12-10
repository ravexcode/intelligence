import { useState } from "preact/hooks";
import { ROLE_LABELS, activeOrg, useCan, useRole, userMessage, type Project } from "@/core";
import { Button, EmptyState, Skeleton, Table, type TableColumn } from "@/design-system";
import { formatDate, formatDateTime, formatRelative, useDocumentTitle } from "@/shared";
import { useProjects } from "@/projects/api";
import { CreateProjectModal } from "@/projects/components/CreateProjectModal";
import { QueryError } from "@/projects/components/QueryError";
import "@/projects/projects.css";

const projectHref = (p: Project) => `/projects/${encodeURIComponent(p.id)}`;

const COLUMNS: TableColumn<Project>[] = [
  {
    key: "name",
    header: "Proyecto",
    rowHeader: true,
    render: (p) => (
      <a class="pj-row-link" href={projectHref(p)}>
        {p.name}
      </a>
    ),
  },
  {
    key: "description",
    header: "Descripción",
    render: (p) => (p.description ? <span class="pj-clamp">{p.description}</span> : <span class="ds-muted">Sin descripción</span>),
  },
  {
    key: "updatedAt",
    header: "Actualizado",
    render: (p) => (
      <time dateTime={p.updatedAt} title={formatDateTime(p.updatedAt)}>
        {formatRelative(p.updatedAt)}
      </time>
    ),
  },
  {
    key: "createdAt",
    header: "Creado",
    render: (p) => <time dateTime={p.createdAt}>{formatDate(p.createdAt)}</time>,
  },
];

/** `/projects`: projects of the active organization. */
export function ProjectsView(_props: Record<string, unknown>) {
  useDocumentTitle("Proyectos");
  const org = activeOrg.value;
  const role = useRole();
  const canCreate = useCan("project:create");
  const projects = useProjects();
  const [creating, setCreating] = useState(false);

  const createButton = canCreate ? (
    <Button variant="primary" onClick={() => setCreating(true)}>
      Crear proyecto
    </Button>
  ) : null;
  const roleNote = !canCreate && role ? (
    <p class="pj-note">
      Crear proyectos requiere el rol Owner. Tu rol en esta organización es {ROLE_LABELS[role]}.
    </p>
  ) : null;

  let body;
  if (!org) {
    body = (
      <EmptyState
        title="Sin organización"
        message="Todavía no perteneces a ninguna organización. Crea una para empezar tu primer proyecto."
        action={
          <Button variant="secondary" href="/onboarding">
            Empezar
          </Button>
        }
      />
    );
  } else if (projects.status === "loading") {
    body = (
      <div aria-busy="true" class="pj-loading">
        <span class="ds-visually-hidden" role="status">
          Cargando proyectos…
        </span>
        <Skeleton shape="row" count={6} />
      </div>
    );
  } else if (projects.status === "error" && projects.error) {
    body = (
      <QueryError
        error={projects.error}
        what="los proyectos"
        permission="org:read"
        onRetry={projects.refetch}
      />
    );
  } else if (projects.items.length === 0) {
    body = (
      <EmptyState
        title="Aún no hay proyectos"
        message={
          canCreate
            ? "Crea el primer proyecto para conectar sus repos y empezar a trabajar issues."
            : "Esta organización no tiene proyectos visibles para ti. Pide a un Owner que cree uno o que te dé acceso."
        }
        action={
          canCreate ? (
            <Button variant="secondary" onClick={() => setCreating(true)}>
              Crear el primer proyecto
            </Button>
          ) : undefined
        }
      />
    );
  } else {
    body = (
      <>
        <Table
          caption={`Proyectos de ${org.name}`}
          captionHidden
          columns={COLUMNS}
          rows={projects.items}
          getRowKey={(p) => p.id}
        />
        <div class="pj-more">
          <p class="ds-eyebrow" aria-live="polite">
            {projects.loadedCount} {projects.loadedCount === 1 ? "proyecto cargado" : "proyectos cargados"}
            {projects.hasMore ? " · hay más" : ""}
          </p>
          {projects.loadMoreError && (
            <p class="pj-inline-error" role="alert">
              No se cargaron más proyectos. {userMessage(projects.loadMoreError.code)}
            </p>
          )}
          {projects.hasMore && (
            <Button variant="secondary" onClick={projects.loadMore} loading={projects.loadingMore}>
              {projects.loadMoreError ? "Reintentar cargar más" : "Cargar más"}
            </Button>
          )}
        </div>
      </>
    );
  }

  return (
    <section class="pj-view" aria-labelledby="view-title">
      <header class="pj-header">
        <div>
          <p class="ds-eyebrow">{org ? org.name : "Organización"}</p>
          <h1 id="view-title" tabIndex={-1}>
            Proyectos
          </h1>
        </div>
        {org && <div class="pj-header__actions">{createButton}</div>}
      </header>
      {org && roleNote}
      {body}
      {canCreate && <CreateProjectModal open={creating} onClose={() => setCreating(false)} />}
    </section>
  );
}
