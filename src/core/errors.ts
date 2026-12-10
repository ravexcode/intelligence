import type { BackendErrorCode, ErrorDetail } from "@/core/types";

/**
 * Client error codes: every backend code plus the ones only the client produces.
 * - network_error: the request never got an HTTP response.
 * - aborted: the caller cancelled (route change, unmount). Never shown to users.
 * - state_mismatch: the OAuth callback `state` does not match the login this tab started.
 */
export type ErrorCode = BackendErrorCode | "network_error" | "aborted" | "state_mismatch";

const BACKEND_CODES: ReadonlySet<string> = new Set<BackendErrorCode>([
  "validation_failed",
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  "idempotency_conflict",
  "rate_limited",
  "invalid_signature",
  "review_required",
  "service_unavailable",
  "internal_error",
]);

export function isBackendCode(value: unknown): value is BackendErrorCode {
  return typeof value === "string" && BACKEND_CODES.has(value);
}

/**
 * Normalized API error. It deliberately has no server message: the UI shows
 * `userMessage(code)` and, when present, the `requestId` for support.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: ErrorDetail[];
  readonly requestId: string | null;

  constructor(init: { status: number; code: ErrorCode; details?: ErrorDetail[]; requestId?: string | null }) {
    super(init.code);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? [];
    this.requestId = init.requestId ?? null;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

export function isAbortError(err: unknown): boolean {
  return (err instanceof ApiError && err.code === "aborted") || (err instanceof DOMException && err.name === "AbortError");
}

/** Fallback code when the body has no recognizable error code. */
export function codeForStatus(status: number): BackendErrorCode {
  switch (status) {
    case 400:
      return "validation_failed";
    case 401:
      return "unauthenticated";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 429:
      return "rate_limited";
    case 502:
    case 503:
    case 504:
      return "service_unavailable";
    default:
      return "internal_error";
  }
}

const MESSAGES: Record<ErrorCode, string> = {
  validation_failed: "Revisa los datos marcados e inténtalo de nuevo.",
  unauthenticated: "Tu sesión terminó. Vuelve a entrar para continuar.",
  forbidden: "Tu rol no permite esta acción.",
  not_found: "No encontramos este elemento o no tienes acceso a él.",
  conflict: "El elemento cambió o ya existe. Actualiza la vista e inténtalo de nuevo.",
  idempotency_conflict: "Esta solicitud ya se envió con otros datos. Vuelve a enviarla.",
  rate_limited: "Demasiadas solicitudes seguidas. Espera un momento e inténtalo de nuevo.",
  invalid_signature: "No pudimos verificar la solicitud.",
  review_required: "Hace falta una revisión aprobada antes de continuar.",
  service_unavailable: "El servicio no está disponible ahora. Inténtalo de nuevo en unos minutos.",
  internal_error: "Algo falló de nuestro lado. Inténtalo de nuevo.",
  network_error: "No hay conexión con el servidor. Comprueba tu red e inténtalo de nuevo.",
  aborted: "La solicitud se canceló.",
  state_mismatch: "El inicio de sesión no coincide con esta pestaña. Vuelve a entrar.",
};

/** Spanish UI text for an error code. Never uses the server message. */
export function userMessage(code: ErrorCode): string {
  return MESSAGES[code] ?? MESSAGES.internal_error;
}

/**
 * Fields rejected by a `validation_failed` error, without the location prefix
 * ("body.title" -> "title"). `issue` is raw zod text in English, so forms show
 * their own Spanish message per field instead of it.
 */
export function invalidFields(err: ApiError): string[] {
  const out = new Set<string>();
  for (const d of err.details) out.add(d.path.replace(/^(body|query|params|header)\./, ""));
  return [...out];
}
