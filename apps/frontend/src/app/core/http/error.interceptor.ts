import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { toApiError } from '../api/api-error';
import { AuthService } from '../auth/auth.service';
import { isApiRequest } from './auth.interceptor';

/**
 * - A 401 from the API triggers ONE silent refresh and retries the request with the new token.
 * - If the refresh fails, the session is cleared and the user goes to /login (keeping the URL).
 * - Every failure reaches components as an `ApiError` with a friendly Spanish message.
 */
const RETRIED = new HttpContextToken(() => false);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      const retryable =
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApiRequest(req) &&
        !req.context.get(RETRIED);
      if (!retryable) return throwError(() => toApiError(error));

      return from(auth.refresh()).pipe(
        switchMap((ok) => {
          if (!ok) {
            void router.navigate(['/login'], { queryParams: { next: router.url } });
            return throwError(() => toApiError(error));
          }
          return next(
            req.clone({
              setHeaders: { Authorization: `Bearer ${auth.token()}` },
              context: req.context.set(RETRIED, true),
            }),
          ).pipe(catchError((retryError: unknown) => throwError(() => toApiError(retryError))));
        }),
      );
    }),
  );
};
