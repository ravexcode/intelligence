import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@intelligence/database';
import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Every error leaves the API with the same predictable, user-friendly shape:
 *
 *   { statusCode, code, message, details?, requestId }
 *
 * - `code` is stable and machine-readable: clients map it to localized copy.
 * - `message` is safe to show to an end user. Internals (stack, SQL) are never sent.
 * - `requestId` matches the `X-Request-Id` header and the server logs, for support.
 */
export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: string[];
  requestId: string;
}

const CODES: Record<number, string> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

const FRIENDLY: Record<number, string> = {
  400: 'Some of the data you sent is not valid.',
  401: 'Your session is missing or has expired. Please sign in again.',
  403: 'You do not have permission to do this.',
  404: 'We could not find what you were looking for.',
  409: 'This conflicts with something that already exists.',
  413: 'The request is too large.',
  415: 'Unsupported content type.',
  429: 'Too many requests. Please wait a moment and try again.',
  500: 'Something went wrong on our side. Please try again.',
  503: 'The service is temporarily unavailable. Please try again shortly.',
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpException');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();

    const { status, message, details } = resolve(exception);

    if (status >= 500) {
      this.logger.error(
        { requestId: request.id, method: request.method, url: request.url },
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ApiErrorBody = {
      statusCode: status,
      code: CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED'),
      message,
      ...(details?.length ? { details } : {}),
      requestId: String(request.id),
    };

    void reply.status(status).send(body);
  }
}

function resolve(exception: unknown): { status: number; message: string; details?: string[] } {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const response = exception.getResponse();
    const raw =
      typeof response === 'object' && response !== null && 'message' in response
        ? (response as { message: unknown }).message
        : response;
    // Validation pipes return an array of issues: expose them as details.
    if (Array.isArray(raw)) {
      return { status, message: FRIENDLY[status] ?? exception.message, details: raw.map(String) };
    }
    // Our own exceptions carry an intentional, user-safe sentence. Framework defaults don't.
    const text = typeof raw === 'string' ? raw : exception.message;
    const isSentence = /[.!?]$/.test(text) && text !== HttpStatus[status];
    return { status, message: status < 500 && isSentence ? text : (FRIENDLY[status] ?? text) };
  }

  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    switch (exception.code) {
      case 'P2025': // record not found (or hidden by RLS)
        return { status: 404, message: FRIENDLY[404]! };
      case 'P2002': // unique constraint
      case 'P2003': // foreign key
        return { status: 409, message: FRIENDLY[409]! };
    }
  }

  // Postgres refused the write by RLS / privileges: never a 500.
  if (isPermissionDenied(exception)) return { status: 403, message: FRIENDLY[403]! };

  // Fastify errors (bad JSON, body too large, unsupported content type) carry statusCode.
  const statusCode = (exception as { statusCode?: unknown } | null)?.statusCode;
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return { status: statusCode, message: FRIENDLY[statusCode] ?? FRIENDLY[400]! };
  }

  return { status: 500, message: FRIENDLY[500]! };
}

function isPermissionDenied(exception: unknown): boolean {
  if (!(exception instanceof Error)) return false;
  const cause = exception.cause instanceof Error ? exception.cause.message : '';
  return /row-level security|permission denied|42501/i.test(`${exception.message} ${cause}`);
}
