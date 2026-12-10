import { useState } from "preact/hooks";
import { invalidFields, ROLE_LABELS, userMessage, type ApiError, type MemberRole } from "@/core";
import { Button, Input, Select, useToast } from "@/design-system";
import { memberDrafts, toMemberBody, useAddMember, validateWho } from "@/settings/api";

export const MEMBER_ROLES: MemberRole[] = ["developer", "reviewer", "viewer"];
export const roleOptions = MEMBER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

const KEY = "new";

/** Adds someone who already signed in to Intelligence. Owner only. */
export function AddMemberForm() {
  const toast = useToast();
  const add = useAddMember();
  const draft = memberDrafts.get(KEY);
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);

  function reject(message: string) {
    setFieldError(message);
    queueMicrotask(() => document.getElementById("member-who")?.focus());
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    if (add.status === "pending") return;
    const current = memberDrafts.peek(KEY);
    setFormError(null);
    setFieldError(undefined);
    const invalid = validateWho(current.who);
    if (invalid) return reject(invalid);
    try {
      const member = await add.mutate(toMemberBody(current));
      memberDrafts.clear(KEY);
      toast.show(`${member.githubLogin} ya es miembro.`);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === "not_found") return reject("No encontramos a esa persona. Tiene que haber entrado en Intelligence al menos una vez.");
      if (apiErr.code === "conflict") return reject("Esa persona ya es miembro de la organización.");
      if (apiErr.code === "validation_failed" && invalidFields(apiErr).some((f) => f === "githubLogin" || f === "email")) {
        return reject("La API rechazó este usuario o correo.");
      }
      setFormError(
        apiErr.code === "forbidden" ? "Añadir miembros requiere rol Owner." : `${userMessage(apiErr.code)} Lo que escribiste se conserva.`,
      );
    }
  }

  return (
    <form class="vw-form" noValidate onSubmit={onSubmit} aria-labelledby="add-member-title">
      <h3 id="add-member-title">Añadir miembro</h3>
      {formError && (
        <p class="vw-alert" role="alert">
          {formError}
        </p>
      )}
      <div class="vw-form__row">
        <Input
          id="member-who"
          label="Usuario de GitHub o correo"
          hint="La persona tiene que haber entrado en Intelligence al menos una vez."
          required
          autoComplete="off"
          spellcheck={false}
          value={draft.who}
          error={fieldError}
          onInput={(e) => memberDrafts.save(KEY, { ...memberDrafts.peek(KEY), who: e.currentTarget.value })}
        />
        <Select
          label="Rol en la organización"
          options={roleOptions}
          value={draft.role}
          onChange={(e) => memberDrafts.save(KEY, { ...memberDrafts.peek(KEY), role: e.currentTarget.value as MemberRole })}
        />
      </div>
      <div>
        <Button type="submit" variant="primary" loading={add.status === "pending"}>
          Añadir miembro
        </Button>
      </div>
    </form>
  );
}
