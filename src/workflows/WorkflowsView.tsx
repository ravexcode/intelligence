import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the workflows section is built (see docs/PLAN.md). */
export function WorkflowsView(_props: Record<string, unknown>) {
  useDocumentTitle("Workflows");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Workflows</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
