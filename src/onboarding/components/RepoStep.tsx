import { useCan, type OrgWithRole } from "@/core";
import { Button, Input, showToast } from "@/design-system";
import { useConnectRepo } from "@/onboarding/api";
import { FormSummary } from "@/onboarding/components/FormSummary";
import { NoPermission } from "@/onboarding/components/NoPermission";
import { StepHeading } from "@/onboarding/components/StepHeading";
import { progress, repoDraft, type OnboardingProgress } from "@/onboarding/store";
import { useStepForm } from "@/onboarding/useStepForm";
import { REPO_MESSAGES, toRepoBody, validateRepo, type RepoField } from "@/onboarding/validation";

const IDS: Record<RepoField, string> = {
  owner: "onb-repo-owner",
  name: "onb-repo-name",
  installationId: "onb-repo-installation",
};
const LABELS: Record<RepoField, string> = {
  owner: "Propietario en GitHub",
  name: "Nombre del repositorio",
  installationId: "Número de instalación de la GitHub App",
};

function finishRepoStep(current: OnboardingProgress, repo: string | null): void {
  progress.value = { ...current, repo, repoDone: true };
}

/** Step 3: connect the first repo. POST /v1/orgs/:orgId/projects/:projectId/repos. */
export function RepoStep({ org, current }: { org: OrgWithRole; current: OnboardingProgress }) {
  const canManage = useCan("repo:manage");
  if (!canManage) {
    return (
      <NoPermission permission="repo:manage" action="Conectar repositorios" orgName={org.name}>
        <div class="onb-actions">
          <Button variant="secondary" onClick={() => finishRepoStep(current, null)}>
            Continuar sin repositorio
          </Button>
        </div>
      </NoPermission>
    );
  }
  return <RepoForm org={org} current={current} />;
}

function RepoForm({ org, current }: { org: OrgWithRole; current: OnboardingProgress }) {
  const connect = useConnectRepo(org.id, current.projectId);
  const form = useStepForm({
    draft: repoDraft,
    validate: validateRepo,
    messages: REPO_MESSAGES,
    mapError: (err) => {
      if (err.code === "not_found") {
        return {
          message:
            "La instalación indicada no tiene acceso a ese repositorio, o no existe. Revisa el propietario, el nombre y el número de instalación.",
        };
      }
      if (err.code === "conflict") return { message: "Ese repositorio ya está conectado a este proyecto." };
      return null;
    },
    submit: async (d) => {
      const repo = await connect.mutate(toRepoBody(d));
      repoDraft.value = { owner: "", name: "", installationId: "" };
      showToast("Repositorio conectado.");
      finishRepoStep(current, `${repo.owner}/${repo.name}`);
    },
  });
  const d = repoDraft.value;

  return (
    <form ref={form.formRef} class="onb-form" noValidate onSubmit={(e) => void form.onSubmit(e)} aria-labelledby="onb-step-title">
      <StepHeading>Conecta el primer repositorio</StepHeading>
      <p class="onb-help">
        Los repositorios se conectan con la GitHub App de Intelligence. La app tiene que estar instalada en la cuenta u
        organización de GitHub dueña del repositorio y tener acceso a él. Se conecta a{" "}
        <strong>{current.projectName}</strong>.
      </p>
      <FormSummary
        errors={form.errors}
        labels={LABELS}
        ids={IDS}
        failure={form.failure}
        failureTitle="No pudimos conectar el repositorio"
      />
      <div class="onb-row">
        <Input
          id={IDS.owner}
          label={LABELS.owner}
          required
          maxLength={39}
          autoComplete="off"
          spellcheck={false}
          hint="Usuario u organización, p. ej. acme."
          value={d.owner}
          error={form.errors.owner}
          onInput={(e) => form.update({ owner: e.currentTarget.value })}
          onBlur={form.onBlur}
        />
        <Input
          id={IDS.name}
          label={LABELS.name}
          required
          maxLength={100}
          autoComplete="off"
          spellcheck={false}
          hint="Sin el propietario, p. ej. web."
          value={d.name}
          error={form.errors.name}
          onInput={(e) => form.update({ name: e.currentTarget.value })}
          onBlur={form.onBlur}
        />
      </div>
      <Input
        id={IDS.installationId}
        label={LABELS.installationId}
        required
        inputMode="numeric"
        autoComplete="off"
        class="onb-mono-field"
        hint="Es el número al final de la dirección de la instalación en GitHub: …/settings/installations/<número>."
        value={d.installationId}
        error={form.errors.installationId}
        onInput={(e) => form.update({ installationId: e.currentTarget.value })}
        onBlur={form.onBlur}
      />
      <div class="onb-actions">
        <Button type="submit" variant="primary" loading={form.submitting}>
          Conectar repositorio
        </Button>
        <Button variant="ghost" disabled={form.submitting} onClick={() => finishRepoStep(current, null)}>
          Conectar más tarde
        </Button>
      </div>
    </form>
  );
}
