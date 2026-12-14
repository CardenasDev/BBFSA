import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, catchError, filter, finalize, switchMap, take, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { SessionNotificationService } from '../services/session-notification.service';

let refreshing = false;
const refreshedToken$ = new BehaviorSubject<string | null>(null);
const IS_RETRY = new HttpContextToken(() => false);

const SESSION_EXPIRED_MESSAGE = 'Su sesión ha expirado. Por favor, inicie sesión nuevamente.';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const session = inject(SessionNotificationService);
  const isApi = request.url.startsWith(environment.apiUrl);
  const isPublicAuth = request.url.endsWith('/auth/login') || request.url.endsWith('/auth/refresh');

  // Tras un 401 por expiración no se envían más peticiones (corta el bucle de solicitudes secundarias).
  if (session.expired()) {
    return throwError(
      () =>
        new HttpErrorResponse({
          status: 401,
          statusText: 'Session expired',
          url: request.url,
          error: { message: 'Token de acceso inválido o expirado.', code: 'TOKEN_EXPIRED' },
        }),
    );
  }

  const token = auth.getAccessToken();
  const authorized = isApi && !isPublicAuth && token
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  /** Limpia credenciales, notifica con toast y redirige a /login. */
  const endSession = (): void => {
    auth.clearSession();
    sessionStorage.clear(); // el sistema usa localStorage; se purga por contrato de re-autenticación segura
    session.notify(SESSION_EXPIRED_MESSAGE);
    void router.navigate(['/login']);
  };

  return next(authorized).pipe(catchError((error: HttpErrorResponse) => {
    const body = error?.error as { message?: string; code?: string } | null;
    const message = body?.message ?? '';
    const isTokenExpired =
      error.status === 401 &&
      (body?.code === 'TOKEN_EXPIRED' || /token de acceso inv[aá]lido o expirado/i.test(message));

    if (error.status !== 401 || !isApi || isPublicAuth || request.context.get(IS_RETRY)) {
      return throwError(() => error);
    }

    // El backend declaró el token inválido/expirado: no vale reintentar con refresh.
    if (isTokenExpired) {
      endSession();
      return throwError(() => error);
    }

    // 401 genérico: intento único de refresh (comportamiento conservador).
    if (!refreshing) {
      refreshing = true; refreshedToken$.next(null);
      return auth.refreshToken().pipe(
        switchMap((tokens) => { refreshedToken$.next(tokens.access_token); return next(request.clone({ context: request.context.set(IS_RETRY, true), setHeaders: { Authorization: `Bearer ${tokens.access_token}` } })); }),
        catchError((refreshError) => { endSession(); return throwError(() => refreshError); }),
        finalize(() => { refreshing = false; }),
      );
    }
    return refreshedToken$.pipe(filter((value): value is string => !!value), take(1), switchMap((newToken) => next(request.clone({ context: request.context.set(IS_RETRY, true), setHeaders: { Authorization: `Bearer ${newToken}` } }))));
  }));
};
