import type { ComponentChildren } from "preact";
import { minimumRoleFor, ROLE_LABELS, userMessage, type ApiError, type Permission } from "@/core";
import { EmptyState, ErrorBlock } from "@/design-system";

/** "Developer" for issue:write, etc. */
export function roleNeeded(perm: Permission): string {
  return ROLE_LABELS[minimumRoleFor(perm)];
}

interface QueryErrorProps {
  error: ApiError;
  /** Permission the data needs, to explain a 403. */
  permission: Permission;
  /** What is being loaded, lower case: "los issues", "este issue". */
  what: string;
  onRetry: () => void;
  retrying?: boolean;
  headingLevel?: 2 | 3;
  /** Rendered for not_found instead of the generic error. */
  notFound?: ComponentChildren;
}

/**
 * Error, no-permission and expired-session states of a read. Never shows the
 * server message or data the API did not return.
 */
export function QueryError({ error, permission, what, onRetry, retrying, headingLevel = 2, notFound }: QueryErrorProps) {
  if (error.code === "forbidden") {
    return (
      <EmptyState
        headingLevel={headingLevel}
        title="Sin permiso"
        message={`Tu rol no permite ver ${what}. Necesitas rol ${roleNeeded(permission)} o superior en este proyecto; pide acceso a un Owner.`}
        action={<a href="/projects">Ir a proyectos</a>}
      />
    );
  }
  if (error.code === "unauthenticated") {
    return (
      <EmptyState
        headingLevel={headingLevel}
        title="Sesión terminada"
        message="Tu sesión terminó. Vuelve a entrar y te traeremos de vuelta aquí."
        action={<a href="/login">Entrar de nuevo</a>}
      />
    );
  }
  if (error.code === "not_found" && notFound) return <>{notFound}</>;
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
