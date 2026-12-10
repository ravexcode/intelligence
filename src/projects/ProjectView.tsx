import type { ComponentChildren } from "preact";
import { useCan, userMessage, type Repo } from "@/core";
import { Button, Card, EmptyState, Panel, Skeleton } from "@/design-system";
import { formatDate, useDocumentTitle } from "@/shared";
import {
  SUMMARY_FANOUT,
  useOpenIssuesSummary,
  useProject,
  useProjectRepos,
  useReviewsSummary,
  useWorkflowsSummary,
  type OpenIssuesSummary,
} from "@/projects/api";
import { ConnectRepoForm } from "@/projects/components/ConnectRepoForm";
import { QueryError, roleNeeded } from "@/projects/components/QueryError";
import "@/projects/projects.css";

const enc = encodeURIComponent;

interface ProjectViewProps {
  id?: string;
  [prop: string]: unknown;
}

/** `/projects/:id`: multi-repo overview of one project. */
export function ProjectView({ id = "" }: ProjectViewProps) {
  const project = useProject(id);
  useDocumentTitle(project.data?.name ?? "Proyecto");

  if (project.status === "loading") {
    return (
      <section class="pj-view" aria-labelledby="view-title" aria-busy="true">
        <header class="pj-header">
          <div>
            <p class="ds-eyebrow">Proyecto</p>
            <h1 id="view-title" tabIndex={-1}>
              <span class="ds-visually-hidden">Cargando proyecto…</span>
              <Skeleton width="16rem" height="2.5rem" shape="block" />
            </h1>
          </div>
        </header>
        <div class="pj-summary" aria-hidden="true">
          <Skeleton shape="block" height="7rem" />
          <Skeleton shape="block" height="7rem" />
          <Skeleton shape="block" height="7rem" />
        </div>
        <Skeleton shape="row" count={3} />
      </section>
    );
  }

  if (project.status === "error" || !project.data) {
    const error = project.error;
    const title = error?.code === "not_found" ? "Proyecto no encontrado" : error?.code === "forbidden" ? "Sin acceso al proyecto" : "Proyecto";
    return (
      <section class="pj-view" aria-labelledby="view-title">
        <header class="pj-header">
          <div>
            <p class="ds-eyebrow">
              <a href="/projects">Proyectos</a>
            </p>
            <h1 id="view-title" tabIndex={-1}>
              {title}
            </h1>
          </div>
        </header>
        {error && <QueryError error={error} what="este proyecto" permission="project:read" onRetry={project.refetch} />}
      </section>
    );
  }

  const p = project.data;
  const base = `/projects/${enc(p.id)}`;
  return (
    <section class="pj-view" aria-labelledby="view-title">
      <header class="pj-header">
        <div>
          <p class="ds-eyebrow">
            <a href="/projects">Proyectos</a>
          </p>
          <h1 id="view-title" tabIndex={-1}>
            {p.name}
          </h1>
          {p.description && <p class="pj-description">{p.description}</p>}
          <p class="ds-muted pj-meta">
            Creado el <time dateTime={p.createdAt}>{formatDate(p.createdAt)}</time>
          </p>
        </div>
        <nav class="pj-header__actions" aria-label="Secciones del proyecto">
          <Button variant="secondary" size="sm" href={`${base}/activity`}>
            Actividad
          </Button>
          <Button variant="secondary" size="sm" href={`${base}/services`}>
            Servicios
          </Button>
        </nav>
      </header>
      <Summary projectId={p.id} base={base} />
      <ReposPanel projectId={p.id} base={base} />
    </section>
  );
}

// ---------------------------------------------------------------- summary

function SummaryCard({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  children: ComponentChildren;
}) {
  return (
    <Card as="article" class="pj-stat" padding="md">
      <h2 class="ds-eyebrow pj-stat__title">{title}</h2>
      <div class="pj-stat__body">{children}</div>
      <a class="pj-stat__link" href={href}>
        {linkLabel}
      </a>
    </Card>
  );
}

function Count({ value, more, label }: { value: number; more: boolean; label: string }) {
  return (
    <p class="pj-stat__value">
      <span class="ds-mono pj-stat__number">
        {value}
        {more ? "+" : ""}
      </span>{" "}
      <span class="pj-stat__label">{label}</span>
    </p>
  );
}

function StatLoading() {
  return (
    <div aria-busy="true">
      <span class="ds-visually-hidden">Cargando…</span>
      <Skeleton shape="block" height="2.5rem" width="6rem" />
    </div>
  );
}

function StatError({ code, onRetry, perm }: { code: Parameters<typeof userMessage>[0]; onRetry: () => void; perm: "issue:read" | "workflow:read" }) {
  if (code === "forbidden") return <p class="pj-stat__note">Necesitas el rol {roleNeeded(perm)} para ver este dato.</p>;
  return (
    <div class="pj-stat__error" role="alert">
      <p>{userMessage(code)}</p>
      <Button variant="ghost" size="sm" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}

function Summary({ projectId, base }: { projectId: string; base: string }) {
  const issues = useOpenIssuesSummary(projectId);
  const workflows = useWorkflowsSummary(projectId);
  const reviews = useReviewsSummary(projectId);

  return (
    <section class="pj-summary" aria-label="Estado del proyecto">
      <SummaryCard title="Issues abiertos" href={`${base}/issues`} linkLabel="Ver issues">
        {issues.data ? (
          <Count value={issues.data.loaded} more={issues.data.hasMore} label={issues.data.loaded === 1 ? "abierto" : "abiertos"} />
        ) : issues.error ? (
          <StatError code={issues.error.code} onRetry={issues.refetch} perm="issue:read" />
        ) : (
          <StatLoading />
        )}
      </SummaryCard>
      <SummaryCard title="Workflows en curso" href={`${base}/workflows`} linkLabel="Ver workflows">
        {workflows.data ? (
          <>
            <Count value={workflows.data.running} more={false} label="corriendo ahora" />
            <p class="pj-stat__note">
              {workflows.data.checked === 0
                ? "Este proyecto aún no tiene workflows."
                : `Último run de ${workflows.data.checked} ${workflows.data.checked === 1 ? "workflow" : "workflows"}${workflows.data.hasMore ? ` (los ${SUMMARY_FANOUT} más recientes)` : ""}.`}
            </p>
          </>
        ) : workflows.error ? (
          <StatError code={workflows.error.code} onRetry={workflows.refetch} perm="workflow:read" />
        ) : (
          <StatLoading />
        )}
      </SummaryCard>
      <SummaryCard title="Esperan revisión" href={`${base}/reviews`} linkLabel="Ver revisiones">
        {reviews.data ? (
          <>
            <Count value={reviews.data.awaiting} more={false} label={reviews.data.awaiting === 1 ? "espera decisión" : "esperan decisión"} />
            <p class="pj-stat__note">
              {reviews.data.inReview === 0
                ? "Ningún issue está en revisión."
                : `De ${reviews.data.inReview} ${reviews.data.inReview === 1 ? "issue" : "issues"} en revisión${reviews.data.hasMore ? ` (los ${SUMMARY_FANOUT} más recientes)` : ""}.`}
            </p>
          </>
        ) : reviews.error ? (
          <StatError code={reviews.error.code} onRetry={reviews.refetch} perm="issue:read" />
        ) : (
          <StatLoading />
        )}
      </SummaryCard>
    </section>
  );
}

// ---------------------------------------------------------------- repos

function RepoFilters({ repos, base, open }: { repos: Repo[]; base: string; open: OpenIssuesSummary | undefined }) {
  if (repos.length === 0) return null;
  return (
    <nav class="pj-filters" aria-label="Issues por repositorio">
      <p class="ds-eyebrow">Issues por repo</p>
      <ul class="pj-chips">
        <li>
          <a class="ds-chip ds-chip--dark pj-chip-link" href={`${base}/issues`}>
            <span>Todos los repos</span>
          </a>
        </li>
        {repos.map((r) => {
          const count = open?.byRepo[r.id];
          return (
            <li key={r.id}>
              <a class="ds-chip ds-chip--hairline pj-chip-link" href={`${base}/issues?repo=${enc(r.id)}`}>
                <span>
                  {r.owner}/{r.name}
                </span>
                {open && (
                  <span class="ds-mono pj-chip-count">
                    <span class="ds-visually-hidden">, abiertos: </span>
                    {count ?? 0}
                    {open.hasMore ? "+" : ""}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ReposPanel({ projectId, base }: { projectId: string; base: string }) {
  const repos = useProjectRepos(projectId);
  const open = useOpenIssuesSummary(projectId);
  const canManage = useCan("repo:manage");

  let list;
  if (repos.status === "loading") {
    list = (
      <div aria-busy="true">
        <span class="ds-visually-hidden">Cargando repositorios…</span>
        <Skeleton shape="row" count={2} />
      </div>
    );
  } else if (repos.status === "error" && repos.error) {
    list = (
      <QueryError error={repos.error} what="los repositorios" permission="project:read" onRetry={repos.refetch} headingLevel={3} />
    );
  } else if (repos.items.length === 0) {
    list = (
      <EmptyState
        headingLevel={3}
        title="Sin repositorios"
        message={
          canManage
            ? "Conecta el primer repositorio de GitHub para traer sus issues y workflows a este proyecto."
            : "Este proyecto aún no tiene repositorios conectados."
        }
      />
    );
  } else {
    list = (
      <>
        <RepoFilters repos={repos.items} base={base} open={open.data} />
        <ul class="pj-repos">
          {repos.items.map((r) => (
            <li key={r.id} class="pj-repo">
              <div>
                <p class="pj-repo__name ds-mono">
                  {r.owner}/{r.name}
                </p>
                <p class="ds-muted pj-meta">
                  Rama <code>{r.defaultBranch}</code> · conectado el <time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
                </p>
              </div>
              <a
                class="pj-repo__external"
                href={`https://github.com/${enc(r.owner)}/${enc(r.name)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Abrir en GitHub<span class="ds-visually-hidden"> (pestaña nueva)</span>
              </a>
            </li>
          ))}
        </ul>
        <p class="ds-eyebrow">
          {repos.loadedCount} {repos.loadedCount === 1 ? "repositorio" : "repositorios"}
        </p>
        {repos.loadMoreError && (
          <p class="pj-inline-error" role="alert">
            No se cargaron más repositorios. {userMessage(repos.loadMoreError.code)}
          </p>
        )}
        {repos.hasMore && (
          <Button variant="secondary" size="sm" onClick={repos.loadMore} loading={repos.loadingMore}>
            Cargar más
          </Button>
        )}
      </>
    );
  }

  return (
    <Panel as="section" class="pj-panel" padding="md" aria-labelledby="pj-repos-title">
      <h2 id="pj-repos-title">Repositorios</h2>
      {list}
      {canManage ? (
        <ConnectRepoForm projectId={projectId} />
      ) : (
        <p class="pj-note">Conectar repositorios requiere el rol {roleNeeded("repo:manage")}.</p>
      )}
    </Panel>
  );
}
