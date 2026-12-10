import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the reviews section is built (see docs/PLAN.md). */
export function ReviewView(_props: Record<string, unknown>) {
  useDocumentTitle("Puerta de merge");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Puerta de merge</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
