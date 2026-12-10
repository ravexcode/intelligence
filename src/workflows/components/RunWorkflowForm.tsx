import { useState } from "preact/hooks";
import { invalidFields, userMessage, type ApiError, type Workflow } from "@/core";
import { Button, Input, useToast } from "@/design-system";
import { roleNeeded } from "@/shared/view";
import { useRunWorkflow, validateRef } from "@/workflows/api";

/** Requests a run of one workflow on a branch or tag. Keeps the ref on any error. */
export function RunWorkflowForm({ projectId, workflow, defaultBranch }: { projectId: string; workflow: Workflow; defaultBranch?: string }) {
  const toast = useToast();
  const run = useRunWorkflow(projectId, workflow.id);
  const [ref, setRef] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const fieldId = `run-ref-${workflow.id}`;

  function reject(message: string) {
    setFieldError(message);
    queueMicrotask(() => document.getElementById(fieldId)?.focus());
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (run.status === "pending") return;
    const value = ref.trim();
    const invalid = validateRef(value);
    setFormError(null);
    setFieldError(undefined);
    if (invalid) return reject(invalid);
    try {
      await run.mutate(value ? { ref: value } : {});
      setRef("");
      toast.show(`Run de ${workflow.name} solicitado.`);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === "validation_failed" && invalidFields(apiErr).includes("ref")) return reject("La API rechazó esta rama o tag.");
      setFormError(
        apiErr.code === "forbidden"
          ? `Tu rol no permite ejecutar workflows en este proyecto. Necesitas rol ${roleNeeded("workflow:run")} o superior.`
          : userMessage(apiErr.code),
      );
    }
  }

  return (
    <form class="vw-form" noValidate onSubmit={onSubmit} aria-label={`Ejecutar ${workflow.name}`}>
      {formError && (
        <p class="vw-alert" role="alert">
          {formError}
        </p>
      )}
      <div class="vw-form__row">
        <Input
          id={fieldId}
          label="Rama o tag"
          hint={`Opcional. Vacío usa ${defaultBranch ?? "la rama por defecto"}.`}
          autoComplete="off"
          spellcheck={false}
          value={ref}
          error={fieldError}
          onInput={(e) => setRef(e.currentTarget.value)}
        />
      </div>
      <div>
        <Button type="submit" variant="primary" loading={run.status === "pending"}>
          Ejecutar workflow
        </Button>
      </div>
    </form>
  );
}
