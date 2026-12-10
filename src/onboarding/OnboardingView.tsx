import { EmptyState } from "@/design-system";
import { useDocumentTitle } from "@/shared";

/** Stub: replaced when the onboarding section is built (see docs/PLAN.md). */
export function OnboardingView(_props: Record<string, unknown>) {
  useDocumentTitle("Primer proyecto");
  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Primer proyecto</h1>
      <EmptyState message="Esta sección aún está en construcción." />
    </section>
  );
}
