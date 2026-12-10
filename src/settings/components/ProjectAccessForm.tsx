import { useState } from "preact/hooks";
import { invalidFields, userMessage, type ApiError, type Member, type MemberRole } from "@/core";
import { Button, Select, useToast } from "@/design-system";
import { accessDrafts, useAddProjectMember, useProjectOptions, type AccessDraft } from "@/settings/api";
import { roleOptions } from "@/settings/components/AddMemberForm";

const KEY = "new";
type Errors = Partial<Record<"projectId" | "userId", string>>;

/** Gives a member access to one project. Everyone but the Owner needs it to see a project. */
export function ProjectAccessForm({ members }: { members: Member[] }) {
  const toast = useToast();
  const projects = useProjectOptions();
  const add = useAddProjectMember();
  const draft = accessDrafts.get(KEY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const items = projects.data?.items ?? [];
  const people = members.filter((m) => m.role !== "owner");

  const update = (patch: Partial<AccessDraft>) => accessDrafts.save(KEY, { ...accessDrafts.peek(KEY), ...patch });

  function reject(next: Errors) {
    setErrors(next);
    const first = next.projectId ? "access-project" : "access-user";
    queueMicrotask(() => document.getElementById(first)?.focus());
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (add.status === "pending") return;
    const d = accessDrafts.peek(KEY);
    setFormError(null);
    setErrors({});
    const missing: Errors = {};
    if (!d.projectId) missing.projectId = "Elige un proyecto.";
    if (!d.userId) missing.userId = "Elige a un miembro.";
    if (missing.projectId || missing.userId) return reject(missing);
    try {
      await add.mutate(d);
      const login = people.find((m) => m.id === d.userId)?.githubLogin ?? "El miembro";
      const project = items.find((p) => p.id === d.projectId)?.name ?? "el proyecto";
      accessDrafts.clear(KEY);
      toast.show(`${login} ya tiene acceso a ${project}.`);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === "conflict") return reject({ userId: "Ese miembro ya tiene acceso a este proyecto." });
      if (apiErr.code === "validation_failed" && invalidFields(apiErr).includes("userId")) return reject({ userId: "La API rechazó a este miembro." });
      setFormError(
        apiErr.code === "forbidden" ? "Dar acceso a un proyecto requiere rol Owner." : `${userMessage(apiErr.code)} Lo que elegiste se conserva.`,
      );
    }
  }

  return (
    <form class="vw-form" noValidate onSubmit={onSubmit} aria-labelledby="access-title">
      <h3 id="access-title">Dar acceso a un proyecto</h3>
      <p class="vw-hint">
        Un miembro ve solo los proyectos a los que tiene acceso. Dentro del proyecto manda el menor de sus dos roles. La API no lista los accesos ya
        dados.
      </p>
      {(formError || projects.error) && (
        <p class="vw-alert" role="alert">
          {formError ?? "No pudimos cargar los proyectos."}{" "}
          {projects.error && (
            <Button variant="ghost" size="sm" onClick={projects.refetch}>
              Reintentar
            </Button>
          )}
        </p>
      )}
      <div class="vw-form__row">
        <Select
          id="access-project"
          label="Proyecto"
          required
          placeholder={projects.status === "loading" ? "Cargando…" : "Elige un proyecto"}
          options={items.map((p) => ({ value: p.id, label: p.name }))}
          value={draft.projectId}
          error={errors.projectId}
          onChange={(e) => update({ projectId: e.currentTarget.value })}
        />
        <Select
          id="access-user"
          label="Miembro"
          required
          placeholder="Elige a un miembro"
          options={people.map((m) => ({ value: m.id, label: m.githubLogin }))}
          value={draft.userId}
          error={errors.userId}
          onChange={(e) => update({ userId: e.currentTarget.value })}
        />
        <Select
          label="Rol en el proyecto"
          options={roleOptions}
          value={draft.role}
          onChange={(e) => update({ role: e.currentTarget.value as MemberRole })}
        />
      </div>
      <div>
        <Button type="submit" variant="secondary" loading={add.status === "pending"}>
          Dar acceso
        </Button>
      </div>
    </form>
  );
}
