import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the auth section is built (see docs/PLAN.md). */
export function CallbackView(_props: Record<string, unknown>) {
  useDocumentTitle("Entrando");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Entrando</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
