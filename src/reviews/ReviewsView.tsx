import { useMemo } from "preact/hooks";
import { currentUser, navigate, useCan } from "@/core";
import { Button, EmptyState, OriginChip, StatusBadge, Table, type TableColumn } from "@/design-system";
import { useOrgMembers } from "@/issues/api";
import { useDocumentTitle, VirtualList } from "@/shared";
import { Loading, LoadMore, QueryError, TimeAgo, ViewHeader, VIRTUALIZE_FROM } from "@/shared/view";
import { decisionBlock, reviewHref, useReviewQueue, type QueueItem } from "@/reviews/api";

/** `/projects/:id/reviews`: issues in review, what waits for a decision and who decides. */
export function ReviewsView({ id: projectId = "" }: { id?: string; path?: string }) {
  useDocumentTitle("Revisiones");
  const queue = useReviewQueue(projectId);
  const members = useOrgMembers();
  const canDecide = useCan("review:decide");
  const userId = currentUser.value?.id ?? null;
  const base = `/projects/${encodeURIComponent(projectId)}`;
  const logins = useMemo(() => new Map((members.data?.items ?? []).map((m) => [m.id, m.githubLogin])), [members.data]);

  // Pending first; inside each group the API order (newest issue first) stays.
  const rows = useMemo(
    () => [...queue.items].sort((a, b) => Number(b.review?.decision === "pending") - Number(a.review?.decision === "pending")),
    [queue.items],
  );
  const pending = rows.filter((r) => r.review?.decision === "pending");
  const mine = pending.filter((r) => r.review && !decisionBlock({ review: r.review, issue: r.issue, userId, canDecide })).length;

  const href = (r: QueueItem) => (r.review ? reviewHref(projectId, r.review) : `${base}/issues/${encodeURIComponent(r.issue.id)}`);

  function next(r: QueueItem): string {
    const { review, issue } = r;
    if (!review) return "Falta pedir la revisión";
    if (review.decision === "approved") return "Falta marcar el issue como listo";
    if (review.decision === "changes_requested") return "Faltan los cambios pedidos";
    if (!decisionBlock({ review, issue, userId, canDecide })) return "Tu decisión";
    if (review.reviewerUserId) return `Decide ${logins.get(review.reviewerUserId) ?? "la persona designada"}`;
    return "Decide un Reviewer u Owner distinto del autor";
  }

  const columns: TableColumn<QueueItem>[] = [
    {
      key: "issue",
      header: "Issue",
      rowHeader: true,
      render: (r) => (
        <a class="vw-link" href={href(r)} tabIndex={-1}>
          {r.issue.title}
        </a>
      ),
    },
    { key: "decision", header: "Revisión", render: (r) => (r.review ? <StatusBadge kind="review" status={r.review.decision} /> : "Sin pedir") },
    { key: "next", header: "Qué falta", render: next },
    { key: "origin", header: "Origen", render: (r) => <OriginChip origin={(r.review ?? r.issue).origin} /> },
    { key: "createdAt", header: "Pedida", render: (r) => (r.review ? <TimeAgo value={r.review.createdAt} /> : "—") },
  ];

  let content;
  if (queue.status === "loading") content = <Loading text="Cargando revisiones…" />;
  else if (queue.status === "error" && queue.error) {
    content = (
      <QueryError
        error={queue.error}
        permission="issue:read"
        what="la cola de revisión"
        onRetry={queue.refetch}
        notFound={
          <EmptyState
            title="Proyecto no encontrado"
            message="El proyecto no existe o no tienes acceso a él."
            action={<a href="/projects">Ir a proyectos</a>}
          />
        }
      />
    );
  } else if (rows.length === 0) {
    content = (
      <EmptyState
        title="Nada espera revisión"
        message="Las revisiones se piden desde un issue abierto."
        action={
          <Button variant="secondary" href={`${base}/issues?status=open`}>
            Ver issues abiertos
          </Button>
        }
      />
    );
  } else {
    content = (
      <>
        <p class="vw-hint" role="status">
          {pending.length} {pending.length === 1 ? "espera decisión" : "esperan decisión"} · {mine} {mine === 1 ? "puede ser tuya" : "pueden ser tuyas"}
          {queue.hasMore ? " · hay más en el servidor" : ""}
        </p>
        {rows.length >= VIRTUALIZE_FROM ? (
          <VirtualList
            class="vw-vlist"
            ariaLabel="Cola de revisión"
            items={rows}
            itemHeight={56}
            height={560}
            getKey={(r) => r.id}
            renderItem={(r) => (
              <div class="vw-entry vw-entry--fixed">
                <a class="vw-link vw-grow" href={href(r)}>
                  {r.issue.title}
                </a>
                {r.review && <StatusBadge kind="review" status={r.review.decision} />}
                <OriginChip origin={(r.review ?? r.issue).origin} />
              </div>
            )}
          />
        ) : (
          <Table
            caption="Cola de revisión"
            captionHidden
            columns={columns}
            rows={rows}
            getRowKey={(r) => r.id}
            keyboardNavigation
            onRowActivate={(r) => navigate(href(r))}
          />
        )}
        <LoadMore list={queue} what="más revisiones" />
      </>
    );
  }

  return (
    <section class="vw" aria-labelledby="view-title">
      <ViewHeader title="Revisiones" parent={{ href: base, label: "Proyecto" }} />
      {content}
    </section>
  );
}
