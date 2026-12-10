import { useState } from "preact/hooks";
import { userMessage, type ApiError, type Issue, type Member, type Repo } from "@/core";
import { Button, Input, Modal, Select, Textarea, useToast } from "@/design-system";
import { useCreateIssue } from "@/issues/api";
import { roleNeeded } from "@/issues/components/StateBlocks";
import { repoLabel } from "@/issues/format";
import { clearDraft, getDraft, saveDraft, type IssueDraft } from "@/issues/store";
import {
  BODY_MAX,
  FIELD_LABELS,
  FIELD_ORDER,
  TITLE_MAX,
  mapApiErrors,
  toCreateBody,
  validateDraft,
  type FieldErrors,
  type IssueField,
} from "@/issues/validation";

const FORM_ID = "create-issue-form";
const fieldId = (f: IssueField) => `create-issue-${f}`;

interface Props {
  projectId: string;
  open: boolean;
  onClose: () => void;
  onCreated: (issue: Issue) => void;
  repos: Repo[];
  members: Member[];
}

function focusFirstInvalid(errors: FieldErrors): void {
  const first = FIELD_ORDER.find((f) => errors[f]);
  if (first) queueMicrotask(() => document.getElementById(fieldId(first))?.focus());
}

function formErrorText(err: ApiError): string {
  switch (err.code) {
    case "forbidden":
      return `Tu rol no permite crear issues en este proyecto. Necesitas rol ${roleNeeded("issue:write")} o superior. Lo que escribiste se conserva.`;
    case "unauthenticated":
      return "Tu sesión terminó. Lo que escribiste se conserva en esta pestaña mientras vuelves a entrar.";
    case "validation_failed":
      return "Revisa los campos marcados.";
    default:
      return `${userMessage(err.code)} Lo que escribiste se conserva.`;
  }
}

/** Modal form for POST .../issues. Keeps what was typed on any error; one Idempotency-Key per attempt. */
export function CreateIssueForm({ projectId, open, onClose, onCreated, repos, members }: Props) {
  const toast = useToast();
  const create = useCreateIssue(projectId);
  const draft = getDraft(projectId);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<{ text: string; unmapped: string[]; requestId: string | null } | null>(null);
  const pending = create.status === "pending";

  function update(field: IssueField, value: string) {
    saveDraft(projectId, { ...getDraft(projectId), [field]: value });
  }

  function onBlur() {
    if (submitted) setErrors((prev) => ({ ...apiOnly(prev), ...validateDraft(getDraft(projectId)) }));
  }

  // Server-side field errors (repo/assignee) stay until the next submit.
  function apiOnly(prev: FieldErrors): FieldErrors {
    return { repoId: prev.repoId, assigneeUserId: prev.assigneeUserId };
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (pending) return;
    setSubmitted(true);
    const current: IssueDraft = getDraft(projectId);
    const clientErrors = validateDraft(current);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      setFormError({ text: "Revisa los campos marcados.", unmapped: [], requestId: null });
      focusFirstInvalid(clientErrors);
      return;
    }
    setErrors({});
    setFormError(null);
    try {
      const issue = await create.mutate(toCreateBody(current));
      clearDraft(projectId);
      setSubmitted(false);
      toast.show("Issue creado.");
      onCreated(issue);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === "validation_failed") {
        const { fields, unmapped } = mapApiErrors(apiErr);
        setErrors(fields);
        focusFirstInvalid(fields);
        setFormError({ text: formErrorText(apiErr), unmapped, requestId: apiErr.requestId });
      } else {
        setFormError({ text: formErrorText(apiErr), unmapped: [], requestId: apiErr.requestId });
      }
    }
  }

  const repoOptions = repos.map((r) => ({ value: r.id, label: repoLabel(r) }));
  const memberOptions = members.map((m) => ({ value: m.id, label: m.githubLogin }));

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!pending) onClose();
      }}
      title="Crear issue"
      description="Lo que escribas se conserva en esta pestaña hasta que lo crees."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form={FORM_ID} loading={pending}>
            Crear issue
          </Button>
        </>
      }
    >
      <form id={FORM_ID} class="iss-form" noValidate onSubmit={onSubmit} aria-busy={pending ? "true" : undefined}>
        {formError && (
          <div class="iss-summary" role="alert">
            <p class="iss-alert">{formError.text}</p>
            {(Object.keys(errors).length > 0 || formError.unmapped.length > 0) && (
              <ul>
                {FIELD_ORDER.filter((f) => errors[f]).map((f) => (
                  <li key={f}>
                    <a href={`#${fieldId(f)}`}>{FIELD_LABELS[f]}</a>: {errors[f]}
                  </li>
                ))}
                {formError.unmapped.length > 0 && <li>La solicitud no es válida. Inténtalo de nuevo.</li>}
              </ul>
            )}
            {formError.requestId && (
              <p class="iss-hint">
                Referencia: <code class="ds-mono">{formError.requestId}</code>
              </p>
            )}
          </div>
        )}
        <Input
          id={fieldId("title")}
          label="Título"
          required
          maxLength={TITLE_MAX}
          autoComplete="off"
          data-autofocus=""
          value={draft.title}
          error={errors.title}
          onInput={(e) => update("title", e.currentTarget.value)}
          onBlur={onBlur}
        />
        <Textarea
          id={fieldId("body")}
          label="Descripción"
          hint="Texto plano. Opcional."
          rows={6}
          maxLength={BODY_MAX}
          value={draft.body}
          error={errors.body}
          onInput={(e) => update("body", e.currentTarget.value)}
          onBlur={onBlur}
        />
        <Select
          id={fieldId("repoId")}
          label="Repositorio"
          hint={repos.length === 0 ? "Este proyecto aún no tiene repositorios conectados." : "Opcional. Con repositorio, el issue se sincroniza con GitHub."}
          placeholder="Sin repositorio"
          options={repoOptions}
          value={draft.repoId}
          error={errors.repoId}
          onChange={(e) => update("repoId", e.currentTarget.value)}
        />
        <Select
          id={fieldId("assigneeUserId")}
          label="Responsable"
          hint="Opcional."
          placeholder="Sin responsable"
          options={memberOptions}
          value={draft.assigneeUserId}
          error={errors.assigneeUserId}
          onChange={(e) => update("assigneeUserId", e.currentTarget.value)}
        />
      </form>
    </Modal>
  );
}
