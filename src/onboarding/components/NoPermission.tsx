import type { ComponentChildren } from "preact";
import { minimumRoleFor, ROLE_LABELS, useRole, type Permission } from "@/core";
import { StepHeading } from "@/onboarding/components/StepHeading";

interface NoPermissionProps {
  permission: Permission;
  /** What the user cannot do, e.g. "Crear proyectos". */
  action: string;
  orgName: string;
  children?: ComponentChildren;
}

/** "Sin permisos" state: names the role needed. Shows no data the API did not return. */
export function NoPermission({ permission, action, orgName, children }: NoPermissionProps) {
  const role = useRole();
  const needed = ROLE_LABELS[minimumRoleFor(permission)];
  return (
    <div class="onb-form">
      <StepHeading>Necesitas otro rol</StepHeading>
      <p>
        {action} en <strong>{orgName}</strong> requiere el rol {needed}
        {role ? `. Tu rol es ${ROLE_LABELS[role]}.` : "."}
      </p>
      <p class="onb-help">Pide a un owner de la organización que lo haga o que cambie tu rol.</p>
      {children}
    </div>
  );
}
