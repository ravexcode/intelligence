import { useId, useRef, useState } from "preact/hooks";
import { invalidFields, type ApiError, type Project } from "@/core";
import { Button, Input, Modal, Textarea, useToast } from "@/design-system";
import { useCreateProject } from "@/projects/api";
import { FormSummary, focusFirst, type FieldErrors } from "@/projects/components/FormSummary";
import { emptyProjectDraft, projectDraft, type ProjectDraft } from "@/projects/store";

type Field = "name" | "description";
const ORDER: Field[] = ["name", "description"];
const LABELS: Record<Field, string> = { name: "Nombre", description: "Descripción" };

export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 2000;

/** Mirrors backend projects/schemas.ts CreateProjectBody. */
export function validateProject(d: ProjectDraft): FieldErrors<Field> {
  const e: FieldErrors<Field> = {};
  const name = d.name.trim();
  if (!name) e.name = "Escribe un nombre.";
  else if (name.length > NAME_MAX) e.name = `Usa como máximo ${NAME_MAX} caracteres.`;
  if (d.description.length > DESCRIPTION_MAX) e.description = `Usa como máximo ${DESCRIPTION_MAX} caracteres.`;
  return e;
}

const API_FIELD_TEXT: Record<Field, string> = {
  name: "La API rechazó el nombre. Revisa su longitud.",
  description: "La API rechazó la descripción. Revisa su longitud.",
};

export interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (project: Project) => void;
}

/** "Crear proyecto" form. Keeps the draft in memory on error; the new project appears in the list on success. */
export function CreateProjectModal({ open, onClose, onCreated }: CreateProjectModalProps) {
  const base = useId();
  const fieldId = (f: Field) => `pj-new-${f}-${base}`;
  const formId = `pj-new-form-${base}`;
  const create = useCreateProject();
  const toast = useToast();
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const draft = projectDraft.value;
  const pending = create.status === "pending";

  function update(field: Field, value: string) {
    projectDraft.value = { ...projectDraft.peek(), [field]: value };
  }

  function onBlur() {
    if (submitted) setErrors(validateProject(projectDraft.peek()));
  }

  function close() {
    setErrors({});
    setApiError(null);
    setSubmitted(false);
    onClose();
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (pending) return;
    setSubmitted(true);
    setApiError(null);
    const current = projectDraft.peek();
    const local = validateProject(current);
    setErrors(local);
    if (Object.keys(local).length > 0) {
      focusFirst(local, ORDER, fieldId);
      return;
    }
    try {
      const project = await create.mutate({ name: current.name.trim(), description: current.description });
      projectDraft.value = emptyProjectDraft();
      toast.show(`Proyecto «${project.name}» creado.`);
      onCreated?.(project);
      close();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === "validation_failed") {
        const mapped: FieldErrors<Field> = {};
        for (const f of invalidFields(apiErr)) if (f === "name" || f === "description") mapped[f] = API_FIELD_TEXT[f];
        setErrors(mapped);
        if (Object.keys(mapped).length > 0) {
          focusFirst(mapped, ORDER, fieldId);
          return;
        }
      }
      setApiError(apiErr);
      focusFirst({}, ORDER, fieldId, summaryRef.current);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Crear proyecto"
      description="Un proyecto agrupa los repos, issues, workflows y revisiones de un mismo producto."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={pending}>
            Crear proyecto
          </Button>
        </>
      }
    >
      <form id={formId} class="pj-form" noValidate onSubmit={onSubmit}>
        <FormSummary
          errors={errors}
          labels={LABELS}
          apiError={apiError}
          forbiddenHint="Crear proyectos requiere el rol Owner."
          fieldId={fieldId}
          summaryRef={summaryRef}
        />
        <Input
          id={fieldId("name")}
          label={LABELS.name}
          required
          autoComplete="off"
          maxLength={NAME_MAX + 50}
          value={draft.name}
          error={errors.name}
          onInput={(e) => update("name", e.currentTarget.value)}
          onBlur={onBlur}
          data-autofocus
        />
        <Textarea
          id={fieldId("description")}
          label={LABELS.description}
          hint={`Opcional. Hasta ${DESCRIPTION_MAX} caracteres.`}
          value={draft.description}
          error={errors.description}
          onInput={(e) => update("description", e.currentTarget.value)}
          onBlur={onBlur}
        />
      </form>
    </Modal>
  );
}
