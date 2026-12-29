import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, catchError, filter, finalize, of, switchMap, take, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EvaluationList } from '../models/evaluation.models';
import { AuthService } from '../services/auth.service';
import { OfflineEvaluationStore } from '../services/offline-evaluation.store';
import { SessionNotificationService } from '../services/session-notification.service';

let refreshing = false;
const refreshedToken$ = new BehaviorSubject<string | null>(null);
const IS_RETRY = new HttpContextToken(() => false);
/** Marca las peticiones de replay de la cola offline para no volver a capturarlas. */
export const OFFLINE_SYNC = new HttpContextToken(() => false);

const SESSION_EXPIRED_MESSAGE = 'Su sesión ha expirado. Por favor, inicie sesión nuevamente.';
const EVALUATIONS_URL = `${environment.apiUrl}/evaluations`;

function isEvaluationsApi(url: string): boolean {
  return url.startsWith(EVALUATIONS_URL);
}

function queryFilters(query: string): { id_area?: number | null; id_cargo?: number | null } {
  const params = new URLSearchParams(query);
  const area = params.get('id_area');
  const cargo = params.get('id_cargo');
  return {
    id_area: area ? Number(area) : null,
    id_cargo: cargo ? Number(cargo) : null,
  };
}

/** Resuelve una petición de evaluaciones contra caché + outbox; null = ruta no offline. */
function offlineEvaluationData(
  method: string,
  path: string,
  query: string,
  body: unknown,
  store: OfflineEvaluationStore,
): unknown {
  const userId = store.currentUserId();
  if (userId == null) return undefined;
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const cache = store.readCache(userId);

  if (method === 'GET' && path === '') return cache.list;
  if (method === 'GET' && path === '/labors/catalog') return cache.labors;
  if (method === 'GET' && path === '/dashboard/latest') return cache.latest ?? null;

  const panelMatch = /^\/(-?\d+)\/management-panel$/.exec(path);
  if (method === 'GET' && panelMatch) {
    const id = Number(panelMatch[1]);
    if (cache.panels[String(id)]) return cache.panels[String(id)];
    const detail = cache.details[String(id)];
    const evaluation = detail?.evaluation ?? cache.list.find((e) => e.id_evaluacion === id) ?? null;
    return evaluation
      ? {
          evaluation,
          labores: [],
          resumen: {
            total_camas_ejecutadas: 0,
            total_meta_camas: 0,
            porcentaje_cobertura_global: null,
            estado_consolidado: 'En Ejecución',
            total_empleados: detail?.employees.length ?? 0,
          },
        }
      : null;
  }

  const availableMatch = /^\/(-?\d+)\/available-employees$/.exec(path);
  if (method === 'GET' && availableMatch) {
    const id = Number(availableMatch[1]);
    return cache.availableEmployees[store.availableEmployeesKey(id, queryFilters(query))] ?? [];
  }

  const detailMatch = /^\/(-?\d+)$/.exec(path);
  if (method === 'GET' && detailMatch) {
    const id = Number(detailMatch[1]);
    if (cache.details[String(id)]) return cache.details[String(id)];
    const evaluation: EvaluationList = cache.list.find((e) => e.id_evaluacion === id) ?? {
      id_evaluacion: id,
      anio: new Date().getFullYear(),
      numero_semana: 1,
      fecha_inicio: '',
      estado: 'BORRADOR',
    };
    return { evaluation, employees: [] };
  }

  if (method === 'POST' && path === '') {
    const created = store.applyCreate(payload, userId);
    store.enqueue('EVAL_CREATE', created.id_evaluacion, {
      ...payload,
      client_uuid: `eval-create-${created.id_evaluacion}`,
    }, userId);
    return created;
  }

  const addEmployeeMatch = /^\/(-?\d+)\/employees$/.exec(path);
  if (method === 'POST' && addEmployeeMatch) {
    const id = Number(addEmployeeMatch[1]);
    const employeeId = Number(payload['id_empleado']);
    const observaciones = (payload['observaciones'] as string | null) ?? null;
    const created = store.applyAddEmployee(id, employeeId, observaciones, userId);
    store.enqueue('EVAL_ADD_EMPLOYEE', id, {
      ...payload,
      client_uuid: `eval-add-${id}-${employeeId}-${created.id_evaluacion_empleado}`,
    }, userId);
    return created;
  }

  const addAllMatch = /^\/(-?\d+)\/employees\/add-all$/.exec(path);
  if (method === 'POST' && addAllMatch) {
    const id = Number(addAllMatch[1]);
    const added = store.applyAddAll(id, {
      id_area: payload['id_area'] == null ? null : Number(payload['id_area']),
      id_cargo: payload['id_cargo'] == null ? null : Number(payload['id_cargo']),
    }, userId);
    store.enqueue('EVAL_ADD_ALL', id, {
      ...payload,
      client_uuid: `eval-add-all-${id}-${Date.now()}`,
    }, userId);
    return {
      insertados: added.length,
      omitidos_duplicados: 0,
      mensaje: `${added.length} empleado(s) registrados localmente, pendientes de sincronización.`,
      empleados: added,
    };
  }

  const removeEmployeeMatch = /^\/(-?\d+)\/employees\/(\d+)$/.exec(path);
  if (method === 'DELETE' && removeEmployeeMatch) {
    const id = Number(removeEmployeeMatch[1]);
    const employeeId = Number(removeEmployeeMatch[2]);
    store.applyRemoveEmployee(id, employeeId, userId);
    store.enqueue('EVAL_REMOVE_EMPLOYEE', id, {
      employee_id: employeeId,
      client_uuid: `eval-remove-${id}-${employeeId}-${Date.now()}`,
    }, userId);
    return { deleted: 1 };
  }

  const scoresMatch = /^\/(-?\d+)\/scores$/.exec(path);
  if (method === 'POST' && scoresMatch) {
    const id = Number(scoresMatch[1]);
    const scores = Array.isArray(payload['calificaciones']) ? payload['calificaciones'] : [];
    store.applySaveScores(id, scores as never[], userId);
    store.enqueue('EVAL_SAVE_SCORES', id, {
      ...payload,
      client_uuid: `eval-scores-${id}-${Date.now()}`,
    }, userId);
    return { scores };
  }

  const deleteMatch = /^\/(-?\d+)$/.exec(path);
  if (method === 'DELETE' && deleteMatch) {
    const id = Number(deleteMatch[1]);
    store.applyDelete(id, userId);
    store.enqueue('EVAL_DELETE', id, {
      client_uuid: `eval-delete-${id}-${Date.now()}`,
    }, userId);
    return { deleted: 1 };
  }

  return undefined;
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const session = inject(SessionNotificationService);
  const offlineStore = inject(OfflineEvaluationStore);
  const isApi = request.url.startsWith(environment.apiUrl);
  const isPublicAuth = request.url.endsWith('/auth/login') || request.url.endsWith('/auth/refresh');
  const isOfflineSync = request.context.get(OFFLINE_SYNC);
  const offlineCapable = isApi && isEvaluationsApi(request.url) && !isOfflineSync;

  /**
   * Sin conexión: responder desde la caché/outbox SIN llamar a next(), de modo
   * que HttpClient no intenta salir a la red ("Provisional headers are shown")
   * y la UI conserva el estado pendiente sin mostrar error.
   */
  if (offlineCapable && typeof navigator !== 'undefined' && !navigator.onLine) {
    const raw = request.urlWithParams.slice(EVALUATIONS_URL.length);
    const [path, query = ''] = raw.split('?');
    const data = offlineEvaluationData(request.method, path, query, request.body, offlineStore);
    if (data !== undefined) {
      return of(new HttpResponse({ status: 200, body: { success: true, message: 'Guardado localmente.', data } }));
    }
  }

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

  return next(authorized).pipe(
    tap((event) => {
      if (offlineCapable && event instanceof HttpResponse && request.method === 'GET') {
        const userId = offlineStore.currentUserId();
        if (userId == null) return;
        const raw = request.urlWithParams.slice(EVALUATIONS_URL.length);
        const [path, query = ''] = raw.split('?');
        const body = event.body as { data?: unknown } | null;
        offlineStore.cacheGet(path, query, body?.data, userId);
      }
    }),
    catchError((error: HttpErrorResponse) => {
      // Caída de red aunque navigator.onLine siga en true (DNS / captive portal / offline parcial).
      if (offlineCapable && error.status === 0) {
        const raw = request.urlWithParams.slice(EVALUATIONS_URL.length);
        const [path, query = ''] = raw.split('?');
        const data = offlineEvaluationData(request.method, path, query, request.body, offlineStore);
        if (data !== undefined) {
          return of(new HttpResponse({ status: 200, body: { success: true, message: 'Guardado localmente.', data } }));
        }
      }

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
    }),
  );
};
