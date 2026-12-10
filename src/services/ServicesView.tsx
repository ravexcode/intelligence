import { useState } from "preact/hooks";
import { useCan, userMessage, type ApiError, type Service, type ServiceHealthStatus, type ServiceKind, type ServiceStatus } from "@/core";
import { Button, Card, Chip, EmptyState, useToast } from "@/design-system";
import { useDocumentTitle } from "@/shared";
import { Loading, LoadMore, QueryError, roleNeeded, TimeAgo, ViewHeader } from "@/shared/view";
import { useServices, useTestService } from "@/services/api";

const KINDS: Record<ServiceKind, string> = {
  github: "GitHub",
  email: "Correo",
  storage: "Almacenamiento",
  observability: "Observabilidad",
  slack: "Slack",
  discord: "Discord",
  stripe: "Stripe",
};
const STATUS: Record<ServiceStatus, string> = { pending: "Pendiente", active: "Activo", failing: "Con fallos", inactive: "Desconectado" };
const HEALTH: Record<ServiceHealthStatus, string> = { unknown: "Sin comprobar", healthy: "Responde", unhealthy: "No responde" };

/** `/projects/:id/services`: connected services, health and scopes. Never a credential. */
export function ServicesView({ id: projectId = "" }: { id?: string; path?: string }) {
  useDocumentTitle("Servicios");
  const list = useServices(projectId);
  const canManage = useCan("services:manage");
  const base = `/projects/${encodeURIComponent(projectId)}`;

  let content;
  if (list.status === "loading") content = <Loading text="Cargando servicios…" rows={3} />;
  else if (list.status === "error" && list.error) {
    content = (
      <QueryError
        error={list.error}
        permission="services:read"
        what="los servicios"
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
  } else if (list.items.length === 0) {
    content = <EmptyState message="Este proyecto no tiene servicios conectados." action={<a href={base}>Volver al proyecto</a>} />;
  } else {
    content = (
      <>
        <ul class="vw-cards" aria-label="Servicios conectados">
          {list.items.map((s) => (
            <li key={s.id}>
              <ServiceCard projectId={projectId} service={s} canManage={canManage} />
            </li>
          ))}
        </ul>
        {!canManage && <p class="vw-hint">Probar una conexión requiere rol {roleNeeded("services:manage")}.</p>}
        <LoadMore list={list} what="más servicios" />
      </>
    );
  }

  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader title="Servicios" parent={{ href: base, label: "Proyecto" }} />
      <p class="vw-hint">Esta vista muestra estado y scopes. Las credenciales se quedan en el servidor.</p>
      {content}
    </section>
  );
}

function ServiceCard({ projectId, service, canManage }: { projectId: string; service: Service; canManage: boolean }) {
  const toast = useToast();
  const test = useTestService(projectId, service.id);
  const [error, setError] = useState<string | null>(null);
  const name = KINDS[service.kind] ?? service.kind;

  async function onTest() {
    setError(null);
    try {
      const { test: result } = await test.mutate(undefined);
      // The reason comes from the server: not shown.
      if (result.ok) toast.show(`${name} responde.`);
      else setError(`${name} no respondió a la prueba.`);
    } catch (err) {
      const { code } = err as ApiError;
      setError(code === "forbidden" ? `Probar una conexión requiere rol ${roleNeeded("services:manage")}.` : userMessage(code));
    }
  }

  return (
    <Card as="article" class="vw-section" aria-label={name}>
      <div class="vw-row">
        <h2>{name}</h2>
        <Chip variant={service.status === "active" ? "glass" : "hairline"}>{STATUS[service.status]}</Chip>
      </div>
      <dl class="vw-meta">
        <dt>Salud</dt>
        <dd>
          {HEALTH[service.health.status]}
          {service.health.lastCheckedAt && (
            <>
              {" · "}
              <TimeAgo value={service.health.lastCheckedAt} />
            </>
          )}
        </dd>
        <dt>Scopes</dt>
        <dd class="vw-row">
          {service.scopes.map((s) => (
            <code key={s} class="ds-mono">
              {s}
            </code>
          ))}
        </dd>
        <dt>{service.disconnectedAt ? "Desconectado" : "Conectado"}</dt>
        <dd>
          <TimeAgo value={service.disconnectedAt ?? service.createdAt} />
        </dd>
      </dl>
      {error && (
        <p class="vw-alert" role="alert">
          {error}
        </p>
      )}
      {canManage && service.status !== "inactive" && (
        <div>
          <Button variant="secondary" size="sm" onClick={onTest} loading={test.status === "pending"}>
            Probar conexión<span class="ds-visually-hidden"> de {name}</span>
          </Button>
        </div>
      )}
    </Card>
  );
}
