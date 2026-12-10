import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the settings section is built (see docs/PLAN.md). */
export function SettingsView(_props: Record<string, unknown>) {
  useDocumentTitle("Ajustes");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Ajustes</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
