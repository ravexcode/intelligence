import { HttpErrorResponse } from '@angular/common/http';

/** Mirror of the backend error body (apps/backend/src/common/filters/http-exception.filter.ts). */
export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: string[];
  requestId: string;
}

/** What components receive: always a friendly, user-facing Spanish message. */
export interface ApiError {
  status: number;
  code: string;
  message: string;
  details: string[];
  requestId?: string;
  retryAfterSeconds?: number;
}

const MESSAGES: Record<string, string> = {
  VALIDATION_FAILED: 'Revisa los datos: hay campos que no son válidos.',
  UNAUTHENTICATED: 'Tu sesión expiró o no has iniciado sesión.',
  FORBIDDEN: 'No tienes permiso para realizar esta acción.',
  NOT_FOUND: 'No encontramos lo que buscabas.',
  CONFLICT: 'Ya existe algo con esos datos.',
  PAYLOAD_TOO_LARGE: 'El contenido es demasiado grande.',
  SERVICE_UNAVAILABLE: 'El servicio no está disponible. Inténtalo en unos segundos.',
  NETWORK: 'No pudimos conectar con el servidor. Revisa tu conexión.',
};
const FALLBACK = 'Algo salió mal. Inténtalo de nuevo.';

export function toApiError(error: unknown): ApiError {
  if (!(error instanceof HttpErrorResponse)) {
    return { status: 0, code: 'UNKNOWN', message: FALLBACK, details: [] };
  }
  if (error.status === 0) {
    return { status: 0, code: 'NETWORK', message: MESSAGES['NETWORK']!, details: [] };
  }

  const body = isApiErrorBody(error.error) ? error.error : undefined;
  const code = body?.code ?? 'REQUEST_FAILED';
  const retryAfter = Number(error.headers.get('Retry-After'));
  const retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined;

  const message =
    code === 'RATE_LIMITED'
      ? `Demasiadas solicitudes. Espera ${retryAfterSeconds ?? 'unos'} segundos e inténtalo de nuevo.`
      : (MESSAGES[code] ?? FALLBACK);

  return {
    status: error.status,
    code,
    message,
    details: body?.details ?? [],
    requestId: body?.requestId ?? error.headers.get('X-Request-Id') ?? undefined,
    retryAfterSeconds,
  };
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return typeof value === 'object' && value !== null && 'code' in value && 'statusCode' in value;
}
