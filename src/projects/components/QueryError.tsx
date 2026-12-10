import { ROLE_LABELS, minimumRoleFor, userMessage, type ApiError, type Permission } from "@/core";
import { Button, EmptyState, ErrorBlock } from "@/design-system";

export interface QueryErrorProps {
  error: ApiError;
  /** What failed to load, e.g. "los proyectos". */
  what: string;
  /** Permission the request needs, for the 403 explanation. */
  permission: Permission;
  onRetry?: () => void;
  retrying?: boolean;
  headingLevel?: 2 | 3;
}

/** Role needed for `perm`, as UI text: "Viewer o superior", "Owner". */
export function roleNeeded(perm: Permission): string {
  const role = minimumRoleFor(perm);
  return role === "owner" ? ROLE_LABELS.owner : `${ROLE_LABELS[role]} o superior`;
}

/**
 * Error state of a read: 403 explains the role, 401 says the session ended,
 * 404 says it does not exist, anything else shows the code text and a retry.
 * Never the server message.
 */
export function QueryError({ error, what, permission, onRetry, retrying, headingLevel = 2 }: QueryErrorProps) {
  if (error.code === "forbidden") {
    return (
      <EmptyState
        headingLevel={headingLevel}
        title="Sin permisos"
        message={`Tu rol no permite ver ${what}. Necesitas el rol ${roleNeeded(permission)} en esta organización o proyecto. Pide acceso a un Owner.`}
      />
    );
  }
  if (error.code === "unauthenticated") {
    return (
      <ErrorBlock
        headingLevel={headingLevel}
        title="Sesión expirada"
        message={`${userMessage(error.code)} Lo que escribiste en esta vista se conserva.`}
        onRetry={onRetry}
      />
    );
  }
  if (error.code === "not_found") {
    return (
      <EmptyState
        headingLevel={headingLevel}
        title="No encontrado"
        message={userMessage(error.code)}
        action={
          <Button variant="secondary" href="/projects">
            Ir a proyectos
          </Button>
        }
      />
    );
  }
  return (
    <ErrorBlock
      headingLevel={headingLevel}
      title={`No pudimos cargar ${what}`}
      message={userMessage(error.code)}
      requestId={error.requestId}
      onRetry={onRetry}
      retrying={retrying}
    />
  );
}
