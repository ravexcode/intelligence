import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the projects section is built (see docs/PLAN.md). */
export function ProjectView(_props: Record<string, unknown>) {
  useDocumentTitle("Proyecto");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Proyecto</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
