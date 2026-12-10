import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the services section is built (see docs/PLAN.md). */
export function ServicesView(_props: Record<string, unknown>) {
  useDocumentTitle("Servicios");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Servicios</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
