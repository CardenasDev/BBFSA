import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EvaluationOutboxItem } from '../models/offline.models';
import { apiErrorMessage } from '../../shared/api-error';
import { OFFLINE_SYNC } from '../interceptors/auth.interceptor';
import { ConnectivityStatusService } from './connectivity-status.service';
import { OfflineEvaluationStore } from './offline-evaluation.store';

const EVALUATIONS_URL = `${environment.apiUrl}/evaluations`;

/**
 * Reintenta FIFO la cola de evaluaciones capturadas sin conexión al recuperar
 * la red. Los reintentos van marcados con OFFLINE_SYNC para no volver a ser
 * interceptados como operaciones locales.
 */
@Injectable({ providedIn: 'root' })
export class OfflineEvaluationService {
  private readonly http = inject(HttpClient);
  private readonly store = inject(OfflineEvaluationStore);
  private readonly connectivity = inject(ConnectivityStatusService);

  private syncPromise: Promise<void> | null = null;
  private syncUserId: number | null = null;

  constructor() {
    this.store.loadForCurrentUser();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        if (this.store.currentUserId() != null) void this.sync();
      });
    }
  }

  get items(): ReadonlyArray<EvaluationOutboxItem> {
    return this.store.items();
  }

  sync(): Promise<void> {
    const userId = this.store.currentUserId();
    if (this.syncPromise) {
      const active = this.syncPromise;
      if (this.syncUserId === userId) return active;
      return active.then(() => (this.store.currentUserId() === userId ? this.sync() : undefined));
    }
    const promise = this.runSync().finally(() => {
      if (this.syncPromise === promise) {
        this.syncPromise = null;
        this.syncUserId = null;
      }
    });
    this.syncPromise = promise;
    this.syncUserId = userId;
    return promise;
  }

  private async runSync(): Promise<void> {
    const userId = this.store.currentUserId();
    if (userId == null || !this.connectivity.online()) {
      this.store.publishPending(userId, true);
      return;
    }

    const pendingAtStart = this.store.readOutbox(userId).filter((i) => i.status === 'PENDIENTE');
    if (pendingAtStart.length === 0) {
      this.store.publishPending(userId, true);
      return;
    }

    const total = pendingAtStart.length;
    let synced = 0;
    let stoppedMessage: string | null = null;
    this.store.setSyncInProgress(true);
    this.store.publish('syncing', userId, 0, total);

    try {
      for (;;) {
        if (this.store.currentUserId() !== userId) break;
        const current = this.store.readOutbox(userId);
        const item = current.find((i) => i.status === 'PENDIENTE');
        if (!item) break;

        this.store.updateItem(userId, item.client_uuid, (i) => ({ ...i, attempts: i.attempts + 1, last_error: null }));
        this.store.publish('syncing', userId, synced, total);

        try {
          await this.replayItem(item, userId);
        } catch (error) {
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          if (status === 401) {
            stoppedMessage = 'Sesión vencida: la sincronización de evaluaciones se reanudará al iniciar sesión.';
            break;
          }
          if (status === 0 || status >= 500) {
            this.store.updateItem(userId, item.client_uuid, (i) => ({
              ...i,
              last_error: apiErrorMessage(error, 'Sin conexión con el servidor.'),
            }));
            stoppedMessage = 'Sincronización de evaluaciones pausada: se reintentará al recuperar la conexión.';
            break;
          }
          this.store.updateItem(userId, item.client_uuid, (i) => ({
            ...i,
            status: 'CONFLICTO',
            last_error: apiErrorMessage(error, 'El servidor rechazó la evaluación.'),
          }));
          continue;
        }

        this.store.remove(item.client_uuid, userId);
        synced += 1;
        this.store.publish('syncing', userId, synced, total);
      }
    } finally {
      this.store.setSyncInProgress(false);
    }

    if (this.store.currentUserId() !== userId) return;
    const remaining = this.store.readOutbox(userId);
    const pending = remaining.filter((i) => i.status === 'PENDIENTE').length;
    const conflicts = remaining.filter((i) => i.status === 'CONFLICTO').length;
    if (stoppedMessage) {
      this.store.publish('paused', userId, synced, total, stoppedMessage);
    } else if (conflicts > 0) {
      this.store.publish('conflict', userId, synced, total);
    } else if (synced > 0) {
      this.store.publish('completed', userId, synced, total);
    } else {
      this.store.publish('idle', userId, 0, 0);
    }
  }

  private async replayItem(item: EvaluationOutboxItem, userId: number): Promise<void> {
    let evaluationId = item.evaluation_id;
    if (evaluationId < 0) {
      const realId = this.findServerIdForTemp(item.evaluation_id, userId);
      if (realId != null) {
        this.store.remapTempId(item.evaluation_id, realId, userId);
        evaluationId = realId;
      }
    }

    if (item.kind === 'EVAL_CREATE') {
      if (evaluationId > 0) {
        // El servidor ya creó la evaluación pero se perdió la respuesta: solo remapeamos.
        return;
      }
      const { client_uuid: _ignored, ...payload } = item.payload;
      const created = await firstValueFrom(
        this.syncRequest<{ id_evaluacion: number }>('POST', EVALUATIONS_URL, payload),
      );
      this.store.remapTempId(item.evaluation_id, created.id_evaluacion, userId);
      return;
    }

    switch (item.kind) {
      case 'EVAL_ADD_EMPLOYEE':
        await firstValueFrom(
          this.syncRequest('POST', `${EVALUATIONS_URL}/${evaluationId}/employees`, {
            id_empleado: item.payload['id_empleado'],
            observaciones: item.payload['observaciones'] ?? null,
          }),
        );
        return;
      case 'EVAL_ADD_ALL':
        await firstValueFrom(
          this.syncRequest('POST', `${EVALUATIONS_URL}/${evaluationId}/employees/add-all`, {
            id_area: item.payload['id_area'] ?? null,
            id_cargo: item.payload['id_cargo'] ?? null,
          }),
        );
        return;
      case 'EVAL_REMOVE_EMPLOYEE':
        await firstValueFrom(
          this.syncRequest('DELETE', `${EVALUATIONS_URL}/${evaluationId}/employees/${item.payload['employee_id']}`),
        );
        return;
      case 'EVAL_SAVE_SCORES':
        await firstValueFrom(
          this.syncRequest('POST', `${EVALUATIONS_URL}/${evaluationId}/scores`, {
            calificaciones: item.payload['calificaciones'] ?? [],
          }),
        );
        return;
      case 'EVAL_DELETE':
        await firstValueFrom(this.syncRequest('DELETE', `${EVALUATIONS_URL}/${evaluationId}`));
        return;
    }
  }

  /** Evita duplicar una evaluación si el POST llegó al servidor pero se perdió la respuesta. */
  private findServerIdForTemp(tempId: number, userId: number): number | null {
    const create = this.store
      .readOutbox(userId)
      .find((i) => i.kind === 'EVAL_CREATE' && i.evaluation_id === tempId);
    if (!create) return null;
    const cache = this.store.readCache(userId);
    const match = cache.list.find(
      (e) =>
        e.id_evaluacion > 0 &&
        e.fecha_inicio === create.payload['fecha_inicio'] &&
        e.anio === Number(create.payload['anio']) &&
        e.numero_semana === Number(create.payload['numero_semana']),
    );
    return match?.id_evaluacion ?? null;
  }

  private syncRequest<T>(method: 'POST' | 'DELETE', url: string, body?: unknown): Observable<T> {
    return this.http
      .request<{ data?: T }>(method, url, {
        body,
        context: new HttpContext().set(OFFLINE_SYNC, true),
      })
      .pipe(map((response) => response?.data as T));
  }
}
