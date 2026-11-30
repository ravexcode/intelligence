import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';

const CLIENT = { 'X-Intelligence-Client': 'web' };

export function isApiRequest(req: HttpRequest<unknown>): boolean {
  return /(^|\/\/[^/]+)\/api\/v\d+\//.test(req.url) || req.url.startsWith('/api/');
}

/** Adds the in-memory bearer token and the client origin to API calls only (never third parties). */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req)) return next(req);
  const token = inject(AuthService).token();
  return next(
    req.clone({ setHeaders: token ? { ...CLIENT, Authorization: `Bearer ${token}` } : CLIENT }),
  );
};
