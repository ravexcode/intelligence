import { useMemo } from "preact/hooks";
import { useCan, type Member } from "@/core";
import { auditOfIssue, useAudit } from "@/activity/api";
import { QueryError, roleNeeded } from "@/issues/components/StateBlocks";
import { AuditTimeline } from "@/shared/AuditTimeline";
import { Loading, LoadMore } from "@/shared/view";

/** Audit trail of one issue and its reviews: who, what, when and from where. */
export function IssueHistory({ issueId, members }: { issueId: string; members: Member[] }) {
  const allowed = useCan("audit:read");
  return (
    <section class="iss-section" aria-labelledby="iss-audit">
      <h2 id="iss-audit">Historial</h2>
      {allowed ? (
        <Trail issueId={issueId} members={members} />
      ) : (
        <p class="ds-muted">El historial viene del registro de auditoría, que requiere rol {roleNeeded("audit:read")}.</p>
      )}
    </section>
  );
}

function Trail({ issueId, members }: { issueId: string; members: Member[] }) {
  const audit = useAudit();
  const logins = useMemo(() => new Map(members.map((m) => [m.id, m.githubLogin])), [members]);
  const entries = useMemo(() => auditOfIssue(audit.items, issueId), [audit.items, issueId]);
  if (audit.status === "loading") return <Loading text="Cargando historial…" rows={2} />;
  if (audit.status === "error" && audit.error) {
    return <QueryError headingLevel={3} error={audit.error} permission="audit:read" what="el historial" onRetry={audit.refetch} />;
  }
  return (
    <>
      {entries.length > 0 ? (
        <AuditTimeline entries={entries} logins={logins} label="Historial del issue" />
      ) : (
        <p class="ds-muted">Ningún evento cargado es de este issue.</p>
      )}
      {audit.hasMore && <p class="iss-hint">El registro es de toda la organización: carga más para ver eventos anteriores.</p>}
      <LoadMore list={audit} what="más historial" />
    </>
  );
}
