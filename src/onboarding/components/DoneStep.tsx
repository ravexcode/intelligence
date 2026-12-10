import { Button } from "@/design-system";
import { StepHeading } from "@/onboarding/components/StepHeading";
import type { OnboardingProgress } from "@/onboarding/store";

/** Step 4: everything is in place; the CTA leads to the project's issues. */
export function DoneStep({ current }: { current: OnboardingProgress }) {
  const base = `/projects/${encodeURIComponent(current.projectId)}`;
  return (
    <div class="onb-form">
      <StepHeading>Crea tu primer issue</StepHeading>
      <p>
        El proyecto <strong>{current.projectName}</strong> está creado
        {current.repo ? (
          <>
            {" "}
            y conectado a <code class="ds-mono">{current.repo}</code>.
          </>
        ) : (
          ". Puedes conectar repositorios más tarde desde el proyecto."
        )}
      </p>
      <p class="onb-help">Los issues registran el trabajo del proyecto. Desde cada issue puedes pedir su revisión.</p>
      <div class="onb-actions">
        <Button href={`${base}/issues`} variant="primary">
          Ir a los issues del proyecto
        </Button>
        <Button href={base} variant="secondary">
          Ver el proyecto
        </Button>
      </div>
    </div>
  );
}
