import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { toApiError } from './api-error';

describe('toApiError', () => {
  it('maps backend codes to friendly Spanish messages', () => {
    const error = toApiError(
      new HttpErrorResponse({
        status: 404,
        error: { statusCode: 404, code: 'NOT_FOUND', message: 'x', requestId: 'r1' },
      }),
    );
    expect(error).toMatchObject({ code: 'NOT_FOUND', requestId: 'r1' });
    expect(error.message).toBe('No encontramos lo que buscabas.');
  });

  it('includes Retry-After seconds for rate limits', () => {
    const error = toApiError(
      new HttpErrorResponse({
        status: 429,
        headers: new HttpHeaders({ 'Retry-After': '30' }),
        error: { statusCode: 429, code: 'RATE_LIMITED', message: 'x', requestId: 'r2' },
      }),
    );
    expect(error.retryAfterSeconds).toBe(30);
    expect(error.message).toContain('30 segundos');
  });

  it('treats status 0 as a network problem', () => {
    expect(toApiError(new HttpErrorResponse({ status: 0 })).code).toBe('NETWORK');
  });
});
