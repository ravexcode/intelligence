import { Button, Input, showToast } from "@/design-system";
import { useCreateOrg } from "@/onboarding/api";
import { FormSummary } from "@/onboarding/components/FormSummary";
import { StepHeading } from "@/onboarding/components/StepHeading";
import { orgDraft } from "@/onboarding/store";
import { useStepForm } from "@/onboarding/useStepForm";
import { ORG_MESSAGES, slugify, toOrgBody, validateOrg, type OrgField } from "@/onboarding/validation";

const IDS: Record<OrgField, string> = { name: "onb-org-name", slug: "onb-org-slug" };
const LABELS: Record<OrgField, string> = { name: "Nombre de la organización", slug: "Identificador" };

/** Step 1: the user has no organization yet. POST /v1/orgs. */
export function OrgStep() {
  const create = useCreateOrg();
  const form = useStepForm({
    draft: orgDraft,
    validate: validateOrg,
    messages: ORG_MESSAGES,
    mapError: (err) =>
      err.code === "conflict" ? { fields: { slug: "Ese identificador ya está en uso. Elige otro." } } : null,
    submit: async (d) => {
      await create.mutate(toOrgBody(d));
      orgDraft.value = { name: "", slug: "", slugEdited: false };
      showToast("Organización creada.");
    },
  });
  const d = orgDraft.value;

  return (
    <form ref={form.formRef} class="onb-form" noValidate onSubmit={(e) => void form.onSubmit(e)} aria-labelledby="onb-step-title">
      <StepHeading>Crea tu organización</StepHeading>
      <p class="onb-help">
        La organización agrupa tus proyectos y a las personas que trabajan en ellos. Serás su owner.
      </p>
      <FormSummary
        errors={form.errors}
        labels={LABELS}
        ids={IDS}
        failure={form.failure}
        failureTitle="No pudimos crear la organización"
      />
      <Input
        id={IDS.name}
        label={LABELS.name}
        required
        maxLength={120}
        autoComplete="organization"
        value={d.name}
        error={form.errors.name}
        onInput={(e) => {
          const name = e.currentTarget.value;
          form.update(d.slugEdited ? { name } : { name, slug: slugify(name) });
        }}
        onBlur={form.onBlur}
      />
      <Input
        id={IDS.slug}
        label={LABELS.slug}
        required
        maxLength={48}
        autoComplete="off"
        spellcheck={false}
        class="onb-mono-field"
        hint="Minúsculas, números y guiones. Identifica a la organización y no se repite entre organizaciones."
        value={d.slug}
        error={form.errors.slug}
        onInput={(e) => form.update({ slug: e.currentTarget.value, slugEdited: true })}
        onBlur={form.onBlur}
      />
      <div class="onb-actions">
        <Button type="submit" variant="primary" loading={form.submitting}>
          Crear organización
        </Button>
      </div>
    </form>
  );
}
