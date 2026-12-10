import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the auth section is built (see docs/PLAN.md). */
export function LoginView(_props: Record<string, unknown>) {
  useDocumentTitle("Entrar");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Entrar</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
