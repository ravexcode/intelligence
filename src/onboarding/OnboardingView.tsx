import { useEffect, useRef } from "preact/hooks";
import { activeOrg, onOrgChange } from "@/core";
import { GlassPanel } from "@/design-system";
import { useDocumentTitle } from "@/shared";
import { DoneStep } from "@/onboarding/components/DoneStep";
import { OrgStep } from "@/onboarding/components/OrgStep";
import { ProjectStep } from "@/onboarding/components/ProjectStep";
import { RepoStep } from "@/onboarding/components/RepoStep";
import { focusStepHeading, StepFocusContext, type StepFocus } from "@/onboarding/components/StepHeading";
import { progress, resetOrgScopedDrafts } from "@/onboarding/store";
import "@/onboarding/onboarding.css";

export type OnboardingStep = "org" | "project" | "repo" | "done";

const STEPS: { id: OnboardingStep; label: string }[] = [
  { id: "org", label: "Organización" },
  { id: "project", label: "Proyecto" },
  { id: "repo", label: "Repositorio" },
  { id: "done", label: "Primer issue" },
];

function Stepper({ step }: { step: OnboardingStep }) {
  const currentIndex = STEPS.findIndex((s) => s.id === step);
  return (
    <ol class="onb-steps" aria-label="Pasos">
      {STEPS.map((s, i) => {
        const state = i < currentIndex ? "Hecho" : i === currentIndex ? "Ahora" : "Pendiente";
        return (
          <li
            key={s.id}
            class={`onb-steps__item onb-steps__item--${state === "Hecho" ? "done" : state === "Ahora" ? "current" : "todo"}`}
            aria-current={i === currentIndex ? "step" : undefined}
          >
            <span class="onb-steps__index ds-mono" aria-hidden="true">
              {i + 1}
            </span>
            <span class="onb-steps__label">{s.label}</span>
            <span class="onb-steps__state ds-eyebrow">{state}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * /onboarding — protected. From no organization to the first issue:
 * organization -> project -> repository -> issues of the project.
 * Drafts and progress live in module signals (onboarding/store.ts).
 */
export function OnboardingView(_props: Record<string, unknown>) {
  useDocumentTitle("Primer proyecto");
  const org = activeOrg.value;
  const p = progress.value;
  const current = org && p && p.orgId === org.id ? p : null;
  const step: OnboardingStep = !org ? "org" : !current ? "project" : !current.repoDone ? "repo" : "done";

  // Drafts belong to one org: switching org clears them (no data crosses orgs).
  useEffect(() => onOrgChange(() => resetOrgScopedDrafts()), []);

  // Move focus to the new step's heading when the step changes (not on first render:
  // the router focuses the h1 then).
  const focusCtl = useRef<StepFocus>({ pending: false }).current;
  const prevStep = useRef(step);
  useEffect(() => {
    if (prevStep.current !== step) focusStepHeading(focusCtl);
    prevStep.current = step;
  }, [step]);

  return (
    <section class="onb" aria-labelledby="onboarding-title">
      <header class="onb-header">
        <p class="ds-eyebrow">Primeros pasos</p>
        <h1 id="onboarding-title" tabIndex={-1}>
          Primer proyecto
        </h1>
        <p class="onb-lead">
          Crea un proyecto, conecta un repositorio de GitHub y llega a la lista de issues. Puedes dejar el repositorio para
          después.
        </p>
      </header>
      <Stepper step={step} />
      <GlassPanel as="div" class="onb-panel">
        <StepFocusContext.Provider value={focusCtl}>
          {step === "org" && <OrgStep />}
          {step === "project" && org && <ProjectStep key={org.id} org={org} />}
          {step === "repo" && org && current && <RepoStep org={org} current={current} />}
          {step === "done" && current && <DoneStep current={current} />}
        </StepFocusContext.Provider>
      </GlassPanel>
    </section>
  );
}
