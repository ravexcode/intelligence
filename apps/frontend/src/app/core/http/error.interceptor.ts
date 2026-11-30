import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { toApiError } from '../api/api-error';
import { AuthService } from '../auth/auth.service';

/**
 * Normalizes every HTTP failure into an `ApiError` with a friendly message.
 * A 401 clears the session and sends the user to /login.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((error: unknown) => {
      const apiError = toApiError(error);
      if (apiError.status === 401 && auth.isAuthenticated()) {
        void auth
          .signOut()
          .then(() => router.navigate(['/login'], { queryParams: { next: router.url } }));
      }
      return throwError(() => apiError);
    }),
  );
};
