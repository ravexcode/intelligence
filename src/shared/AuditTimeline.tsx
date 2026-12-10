import type { AuditEntry } from "@/core";
import { OriginChip } from "@/design-system";
import { shortId } from "@/shared/uuid";
import { TimeAgo, VIRTUALIZE_FROM } from "@/shared/view";
import { VirtualList } from "@/shared/VirtualList";

/** Actions the backend records (recordAudit calls). Unknown ones show their raw name. */
export const AUDIT_ACTIONS: Record<string, string> = {
  "org.created": "Creó la organización",
  "org.member_added": "Añadió un miembro a la organización",
  "project.created": "Creó el proyecto",
  "project.member_added": "Dio acceso al proyecto a un miembro",
  "repo.connected": "Conectó un repositorio",
  "issue.created": "Creó un issue",
  "issue.marked_ready": "Marcó un issue como listo",
  "issue.closed": "Cerró un issue",
  "issue.synced": "Sincronizó un issue con GitHub",
  "issue.sync_failed": "Falló la sincronización de un issue",
  "review.requested": "Pidió una revisión",
  "review.decided": "Decidió una revisión",
  "workflow.synced": "Sincronizó los workflows",
  "workflow.run_requested": "Solicitó un run",
  "workflow.dispatch_failed": "GitHub no aceptó un run",
  "service.connected": "Conectó un servicio",
  "service.tested": "Probó un servicio",
  "service.scopes_changed": "Cambió los scopes de un servicio",
  "service.disconnected": "Desconectó un servicio",
  "service.health_changed": "Cambió la salud de un servicio",
  "mcp_token.created": "Creó un token MCP",
  "mcp_token.revoked": "Revocó un token MCP",
};

export function auditText(e: AuditEntry): string {
  if (e.action === "review.decided") {
    if (e.metadata.decision === "approved") return "Aprobó una revisión";
    if (e.metadata.decision === "changes_requested") return "Pidió cambios en una revisión";
  }
  return AUDIT_ACTIONS[e.action] ?? e.action;
}

const ref = (v: unknown): string | null => (typeof v === "string" && v ? encodeURIComponent(v) : null);

/** Route of the audited element, when it has one. */
export function auditHref(e: AuditEntry): string | null {
  const project = ref(e.projectId);
  const target = ref(e.targetId);
  if (!project || !target) return null;
  const base = `/projects/${project}`;
  switch (e.targetType) {
    case "issue":
      return `${base}/issues/${target}`;
    case "review": {
      const issue = ref(e.metadata.issueId);
      return `${base}/reviews/${target}${issue ? `?issue=${issue}` : ""}`;
    }
    case "workflow_run": {
      const workflow = ref(e.metadata.workflowId);
      return `${base}/workflows/${target}${workflow ? `?workflow=${workflow}` : ""}`;
    }
    case "service":
      return `${base}/services`;
    case "repo":
    case "project":
      return base;
    default:
      return null;
  }
}

function actorName(e: AuditEntry, logins: ReadonlyMap<string, string>): string {
  if (e.actorKind === "system") return "Sistema";
  const login = e.actorUserId ? (logins.get(e.actorUserId) ?? `Usuario ${shortId(e.actorUserId)}`) : "Usuario";
  return e.actorKind === "mcp" ? `${login} vía MCP` : login;
}

function Entry({ e, logins, fixed }: { e: AuditEntry; logins: ReadonlyMap<string, string>; fixed?: boolean }) {
  const href = auditHref(e);
  const text = auditText(e);
  return (
    <div class={fixed ? "vw-entry vw-entry--fixed" : "vw-entry"}>
      <span class="vw-grow">
        <strong>{actorName(e, logins)}</strong> · {href ? <a href={href}>{text}</a> : text}
      </span>
      <OriginChip origin={e.surface} />
      <span class="vw-hint">
        <TimeAgo value={e.createdAt} />
      </span>
    </div>
  );
}

interface AuditTimelineProps {
  entries: readonly AuditEntry[];
  /** User id to GitHub login. */
  logins: ReadonlyMap<string, string>;
  label: string;
}

/** Who did what, when and from where. Windowed from VIRTUALIZE_FROM entries. */
export function AuditTimeline({ entries, logins, label }: AuditTimelineProps) {
  if (entries.length >= VIRTUALIZE_FROM) {
    return (
      <VirtualList
        class="vw-vlist"
        ariaLabel={label}
        items={entries}
        itemHeight={56}
        height={560}
        getKey={(e) => e.id}
        renderItem={(e) => <Entry e={e} logins={logins} fixed />}
      />
    );
  }
  return (
    <ol class="vw-timeline" aria-label={label}>
      {entries.map((e) => (
        <li key={e.id}>
          <Entry e={e} logins={logins} />
        </li>
      ))}
    </ol>
  );
}
