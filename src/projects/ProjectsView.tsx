import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the projects section is built (see docs/PLAN.md). */
export function ProjectsView(_props: Record<string, unknown>) {
  useDocumentTitle("Proyectos");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Proyectos</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
