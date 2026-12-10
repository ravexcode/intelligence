import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the issues section is built (see docs/PLAN.md). */
export function IssueView(_props: Record<string, unknown>) {
  useDocumentTitle("Issue");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Issue</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
