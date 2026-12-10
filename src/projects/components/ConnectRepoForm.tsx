import { useId, useRef, useState } from "preact/hooks";
import { invalidFields, type ApiError, type ConnectRepoBody } from "@/core";
import { Button, Input, useToast } from "@/design-system";
import { useConnectRepo } from "@/projects/api";
import { FormSummary, focusFirst, type FieldErrors } from "@/projects/components/FormSummary";
import { emptyRepoDraft, repoDrafts, type RepoDraft } from "@/projects/store";

type Field = "owner" | "name" | "installationId";
const ORDER: Field[] = ["owner", "name", "installationId"];
const LABELS: Record<Field, string> = { owner: "Propietario", name: "Repositorio", installationId: "ID de instalación de la GitHub App" };

const OWNER_RE = /^[A-Za-z0-9-]+$/;
const NAME_RE = /^[A-Za-z0-9._-]+$/;

/** Mirrors backend repos/schemas.ts ConnectRepoBody. */
export function validateRepo(d: RepoDraft): FieldErrors<Field> {
  const e: FieldErrors<Field> = {};
  const owner = d.owner.trim();
  const name = d.name.trim();
  if (!owner) e.owner = "Escribe el usuario u organización de GitHub.";
  else if (owner.length > 39 || !OWNER_RE.test(owner)) e.owner = "Usa letras, números y guiones (máximo 39).";
  if (!name) e.name = "Escribe el nombre del repositorio.";
  else if (name.length > 100 || !NAME_RE.test(name)) e.name = "Usa letras, números, punto, guion o guion bajo (máximo 100).";
  const id = d.installationId.trim();
  if (!id) e.installationId = "Escribe el ID de instalación.";
  else if (!/^\d+$/.test(id) || Number(id) <= 0 || !Number.isSafeInteger(Number(id))) e.installationId = "Debe ser un número entero positivo.";
  return e;
}

const API_FIELD_TEXT: Record<Field, string> = {
  owner: "La API rechazó el propietario.",
  name: "La API rechazó el nombre del repositorio.",
  installationId: "La API rechazó el ID de instalación.",
};

function connectErrorText(err: ApiError): ApiError | string {
  // 404 from connect means GitHub did not find the repo for that installation (repos/service.ts).
  if (err.code === "not_found") return "GitHub no encontró ese repositorio con esa instalación. Revisa los datos y que la GitHub App tenga acceso.";
  if (err.code === "conflict") return "Ese repositorio ya está conectado a este proyecto.";
  return err;
}

/** Connect a GitHub repo to the project. Only rendered when the role has repo:manage. */
export function ConnectRepoForm({ projectId }: { projectId: string }) {
  const base = useId();
  const fieldId = (f: Field) => `pj-repo-${f}-${base}`;
  const connect = useConnectRepo(projectId);
  const toast = useToast();
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const draft = repoDrafts.value[projectId] ?? emptyRepoDraft();
  const pending = connect.status === "pending";

  const current = () => repoDrafts.peek()[projectId] ?? emptyRepoDraft();
  function update(field: Field, value: string) {
    repoDrafts.value = { ...repoDrafts.peek(), [projectId]: { ...current(), [field]: value } };
  }
  function onBlur() {
    if (submitted) setErrors(validateRepo(current()));
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (pending) return;
    setSubmitted(true);
    setApiError(null);
    setMessage(null);
    const d = current();
    const local = validateRepo(d);
    setErrors(local);
    if (Object.keys(local).length > 0) {
      focusFirst(local, ORDER, fieldId);
      return;
    }
    const body: ConnectRepoBody = { owner: d.owner.trim(), name: d.name.trim(), installationId: Number(d.installationId.trim()) };
    try {
      const repo = await connect.mutate(body);
      const { [projectId]: _done, ...rest } = repoDrafts.peek();
      repoDrafts.value = rest;
      setSubmitted(false);
      toast.show(`Repositorio ${repo.owner}/${repo.name} conectado.`);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === "validation_failed") {
        const mapped: FieldErrors<Field> = {};
        for (const f of invalidFields(apiErr)) if (f in LABELS) mapped[f as Field] = API_FIELD_TEXT[f as Field];
        setErrors(mapped);
        if (Object.keys(mapped).length > 0) {
          focusFirst(mapped, ORDER, fieldId);
          return;
        }
      }
      const text = connectErrorText(apiErr);
      if (typeof text === "string") setMessage(text);
      else setApiError(text);
      focusFirst({}, ORDER, fieldId, summaryRef.current);
    }
  }

  return (
    <form class="pj-form pj-form--inline" noValidate onSubmit={onSubmit} aria-labelledby={`pj-repo-title-${base}`}>
      <h3 id={`pj-repo-title-${base}`}>Conectar repositorio</h3>
      {message ? (
        <div class="pj-form-summary" role="alert" tabIndex={-1} ref={summaryRef}>
          <p>{message}</p>
        </div>
      ) : (
        <FormSummary
          errors={errors}
          labels={LABELS}
          apiError={apiError}
          forbiddenHint="Conectar repos requiere el rol Developer o superior en este proyecto."
          fieldId={fieldId}
          summaryRef={summaryRef}
        />
      )}
      <div class="pj-form__row">
        <Input
          id={fieldId("owner")}
          label={LABELS.owner}
          required
          autoComplete="off"
          spellcheck={false}
          value={draft.owner}
          error={errors.owner}
          onInput={(e) => update("owner", e.currentTarget.value)}
          onBlur={onBlur}
        />
        <Input
          id={fieldId("name")}
          label={LABELS.name}
          required
          autoComplete="off"
          spellcheck={false}
          value={draft.name}
          error={errors.name}
          onInput={(e) => update("name", e.currentTarget.value)}
          onBlur={onBlur}
        />
        <Input
          id={fieldId("installationId")}
          label={LABELS.installationId}
          hint="Aparece en la URL de la instalación de la GitHub App."
          required
          inputMode="numeric"
          autoComplete="off"
          value={draft.installationId}
          error={errors.installationId}
          onInput={(e) => update("installationId", e.currentTarget.value)}
          onBlur={onBlur}
        />
      </div>
      <div>
        <Button type="submit" variant="secondary" loading={pending}>
          Conectar repositorio
        </Button>
      </div>
    </form>
  );
}
