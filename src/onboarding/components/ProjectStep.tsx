import { useState } from "preact/hooks";
import { useCan, userMessage, type OrgWithRole } from "@/core";
import { Button, ErrorBlock, Input, Skeleton, showToast, Textarea } from "@/design-system";
import { useCreateProject, useHasProjects } from "@/onboarding/api";
import { FormSummary } from "@/onboarding/components/FormSummary";
import { NoPermission } from "@/onboarding/components/NoPermission";
import { StepHeading } from "@/onboarding/components/StepHeading";
import { progress, projectDraft } from "@/onboarding/store";
import { useStepForm } from "@/onboarding/useStepForm";
import { PROJECT_MESSAGES, toProjectBody, validateProject, type ProjectField } from "@/onboarding/validation";

const IDS: Record<ProjectField, string> = { name: "onb-project-name", description: "onb-project-description" };
const LABELS: Record<ProjectField, string> = { name: "Nombre del proyecto", description: "Descripción" };

/** Step 2: first project of the active org. POST /v1/orgs/:orgId/projects. */
export function ProjectStep({ org }: { org: OrgWithRole }) {
  const canCreate = useCan("project:create");
  const has = useHasProjects(canCreate ? org.id : null);
  const [wantsAnother, setWantsAnother] = useState(false);

  if (!canCreate) {
    return (
      <NoPermission permission="project:create" action="Crear proyectos" orgName={org.name}>
        <div class="onb-actions">
          <Button href="/projects" variant="secondary">
            Ir a proyectos
          </Button>
        </div>
      </NoPermission>
    );
  }

  if (has.status === "loading") {
    return (
      <div class="onb-form" aria-busy="true">
        <StepHeading>Crea tu primer proyecto</StepHeading>
        <p class="ds-visually-hidden" role="status">
          Cargando proyectos de la organización…
        </p>
        <Skeleton shape="line" width="60%" />
        <Skeleton shape="block" height="2.75rem" count={2} />
      </div>
    );
  }

  if (has.status === "error" && has.error) {
    return (
      <div class="onb-form">
        <StepHeading>Crea tu primer proyecto</StepHeading>
        <ErrorBlock
          headingLevel={3}
          title="No pudimos comprobar tus proyectos"
          message={userMessage(has.error.code)}
          requestId={has.error.requestId}
          onRetry={has.refetch}
          retrying={has.isFetching}
        />
      </div>
    );
  }

  if (has.data && !wantsAnother) {
    return (
      <div class="onb-form">
        <StepHeading>Tu organización ya tiene proyectos</StepHeading>
        <p>
          <strong>{org.name}</strong> ya tiene al menos un proyecto. Puedes ir a la lista o crear otro aquí.
        </p>
        <div class="onb-actions">
          <Button href="/projects" variant="primary">
            Ir a proyectos
          </Button>
          <Button variant="secondary" onClick={() => setWantsAnother(true)}>
            Crear otro proyecto
          </Button>
        </div>
      </div>
    );
  }

  return <ProjectForm org={org} />;
}

function ProjectForm({ org }: { org: OrgWithRole }) {
  const create = useCreateProject(org.id);
  const form = useStepForm({
    draft: projectDraft,
    validate: validateProject,
    messages: PROJECT_MESSAGES,
    submit: async (d) => {
      const project = await create.mutate(toProjectBody(d));
      projectDraft.value = { name: "", description: "" };
      showToast("Proyecto creado.");
      progress.value = { orgId: org.id, projectId: project.id, projectName: project.name, repo: null, repoDone: false };
    },
  });
  const d = projectDraft.value;

  return (
    <form ref={form.formRef} class="onb-form" noValidate onSubmit={(e) => void form.onSubmit(e)} aria-labelledby="onb-step-title">
      <StepHeading>Crea tu primer proyecto</StepHeading>
      <p class="onb-help">
        Un proyecto reúne uno o varios repositorios con sus issues, workflows y revisiones. Se crea en{" "}
        <strong>{org.name}</strong>.
      </p>
      <FormSummary
        errors={form.errors}
        labels={LABELS}
        ids={IDS}
        failure={form.failure}
        failureTitle="No pudimos crear el proyecto"
      />
      <Input
        id={IDS.name}
        label={LABELS.name}
        required
        maxLength={120}
        autoComplete="off"
        value={d.name}
        error={form.errors.name}
        onInput={(e) => form.update({ name: e.currentTarget.value })}
        onBlur={form.onBlur}
      />
      <Textarea
        id={IDS.description}
        label={LABELS.description}
        hint="Opcional. Hasta 2000 caracteres."
        maxLength={2000}
        rows={4}
        value={d.description}
        error={form.errors.description}
        onInput={(e) => form.update({ description: e.currentTarget.value })}
        onBlur={form.onBlur}
      />
      <div class="onb-actions">
        <Button type="submit" variant="primary" loading={form.submitting}>
          Crear proyecto
        </Button>
      </div>
    </form>
  );
}
