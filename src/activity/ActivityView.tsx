import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the activity section is built (see docs/PLAN.md). */
export function ActivityView(_props: Record<string, unknown>) {
  useDocumentTitle("Actividad");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Actividad</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
