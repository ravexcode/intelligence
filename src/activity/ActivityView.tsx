import { useMemo } from "preact/hooks";
import { useCan } from "@/core";
import { Button, EmptyState, Select } from "@/design-system";
import { filterAudit, useAudit } from "@/activity/api";
import { useOrgMembers } from "@/issues/api";
import { useDocumentTitle, useQueryParams } from "@/shared";
import { AuditTimeline } from "@/shared/AuditTimeline";
import { Loading, LoadMore, QueryError, roleNeeded, ViewHeader } from "@/shared/view";

const TYPES = [
  { value: "", label: "Todo" },
  { value: "issue", label: "Issues" },
  { value: "review", label: "Revisiones" },
  { value: "workflow_run", label: "Runs" },
  { value: "repo", label: "Repositorios" },
  { value: "service", label: "Servicios" },
  { value: "user", label: "Miembros" },
];
const SURFACES = [
  { value: "", label: "Todos" },
  { value: "api", label: "Web" },
  { value: "zed", label: "Zed" },
  { value: "mcp", label: "MCP" },
  { value: "agent", label: "Agente" },
  { value: "system", label: "Sistema" },
];
const known = (options: { value: string }[], v: string | undefined) => (options.some((o) => o.value === v) ? (v as string) : "");

/** `/projects/:id/activity`: audit trail of one project. */
export function ActivityView({ id: projectId = "" }: { id?: string; path?: string }) {
  useDocumentTitle("Actividad");
  const allowed = useCan("audit:read");
  const base = `/projects/${encodeURIComponent(projectId)}`;
  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader title="Actividad" parent={{ href: base, label: "Proyecto" }} />
      {allowed ? (
        <Trail projectId={projectId} />
      ) : (
        <EmptyState
          title="Sin permiso"
          message={`El registro de auditoría requiere rol ${roleNeeded("audit:read")}. Los issues del proyecto muestran su estado actual.`}
          action={
            <Button variant="secondary" href={`${base}/issues`}>
              Ver issues
            </Button>
          }
        />
      )}
    </section>
  );
}

function Trail({ projectId }: { projectId: string }) {
  const [params, setParams] = useQueryParams();
  const type = known(TYPES, params.type);
  const surface = known(SURFACES, params.origen);
  const audit = useAudit();
  const members = useOrgMembers();
  const logins = useMemo(() => new Map((members.data?.items ?? []).map((m) => [m.id, m.githubLogin])), [members.data]);
  const entries = useMemo(() => filterAudit(audit.items, projectId, { type, surface }), [audit.items, projectId, type, surface]);
  const filtered = Boolean(type || surface);

  if (audit.status === "loading") return <Loading text="Cargando actividad…" rows={8} />;
  if (audit.status === "error" && audit.error) {
    return <QueryError error={audit.error} permission="audit:read" what="la actividad" onRetry={audit.refetch} />;
  }
  return (
    <>
      <div class="vw-filters" role="group" aria-label="Filtrar actividad">
        <Select label="Tipo" options={TYPES} value={type} onChange={(e) => setParams({ type: e.currentTarget.value })} />
        <Select label="Origen" options={SURFACES} value={surface} onChange={(e) => setParams({ origen: e.currentTarget.value })} />
      </div>
      <p class="vw-hint" role="status">
        {entries.length} {entries.length === 1 ? "evento cargado" : "eventos cargados"} de este proyecto.
        {audit.hasMore ? " El registro es de toda la organización: carga más para ver eventos anteriores." : ""}
      </p>
      {entries.length > 0 ? (
        <AuditTimeline entries={entries} logins={logins} label="Actividad del proyecto" />
      ) : (
        <EmptyState
          message={filtered ? "Ningún evento cargado coincide con estos filtros." : "Aún no hay actividad cargada de este proyecto."}
          action={
            filtered && (
              <Button variant="secondary" onClick={() => setParams({ type: null, origen: null })}>
                Quitar filtros
              </Button>
            )
          }
        />
      )}
      <LoadMore list={audit} what="más actividad" />
    </>
  );
}
