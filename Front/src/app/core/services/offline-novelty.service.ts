import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, forkJoin, map } from 'rxjs';
import { Employee, SocialSecurityEntity } from '../models/api.models';
import {
  OFFLINE_DEVICE_ID_KEY,
  SNAPSHOT_STALE_MS,
  NoveltySnapshot,
  OutboxItem,
  OutboxItemKind,
  OutboxPayload,
  SnapshotEmployee,
  SyncUiKind,
  offlineOutboxKey,
  offlineSnapshotKey,
} from '../models/offline.models';

export { OFFLINE_DEVICE_ID_KEY, SNAPSHOT_STALE_MS, offlineOutboxKey, offlineSnapshotKey };
import { DisabilityPayload, NoveltyPayload, NoveltyType } from '../models/novelty.models';
import { apiErrorMessage } from '../../shared/api-error';
import { AuthService } from './auth.service';
import { CatalogService } from './catalog.service';
import { ConnectivityStatusService } from './connectivity-status.service';
import { EmployeeService } from './employee.service';
import { NoveltyService } from './novelty.service';

export interface SnapshotSource {
  employees: ReadonlyArray<Employee | SnapshotEmployee>;
  types: NoveltyType[];
  eps: SocialSecurityEntity[];
}

/**
 * Snapshot trimmed de catálogos y outbox FIFO por usuario en localStorage.
 * La outbox es la fuente de verdad en almacenamiento: cada mutación relee,
 * escribe y luego refleja el signal. Un ítem solo sale de la cola tras ACK
 * del servidor o descarte explícito del operario.
 */
@Injectable({ providedIn: 'root' })
export class OfflineNoveltyService {
  private readonly auth = inject(AuthService);
  private readonly connectivity = inject(ConnectivityStatusService);
  private readonly noveltyApi = inject(NoveltyService);
  private readonly employeesApi = inject(EmployeeService);
  private readonly catalogs = inject(CatalogService);

  private readonly itemsState = signal<OutboxItem[]>([]);
  readonly items = this.itemsState.asReadonly();

  private loadedUserId: number | null = null;
  private syncPromise: Promise<void> | null = null;
  private syncUserId: number | null = null;
  private syncInProgress = false;

  constructor() {
    if (typeof window !== 'undefined') {
      // Al recuperar la señal se reanuda el lote (también tras un 401, vía re-login).
      window.addEventListener('online', () => {
        if (this.currentUserId() != null) void this.sync();
      });
    }
  }

  // ---------- identidad / claves ----------

  deviceId(): string {
    try {
      const existing = localStorage.getItem(OFFLINE_DEVICE_ID_KEY);
      if (existing) return existing;
      const created = generateUuid();
      localStorage.setItem(OFFLINE_DEVICE_ID_KEY, created);
      return created;
    } catch {
      return generateUuid();
    }
  }

  currentUserId(): number | null {
    return this.auth.getCurrentUser()?.id_usuario ?? null;
  }

  // ---------- snapshot ----------

  toSnapshotEmployees(employees: ReadonlyArray<Employee | SnapshotEmployee>): SnapshotEmployee[] {
    return employees.map((e) => ({
      id_empleado: e.id_empleado,
      nombre_completo:
        ('nombre_completo' in e && e.nombre_completo) || `${'nombres' in e ? e.nombres ?? '' : ''} ${'apellidos' in e ? e.apellidos ?? '' : ''}`.trim(),
      nombres: 'nombres' in e ? e.nombres : undefined,
      apellidos: 'apellidos' in e ? e.apellidos : undefined,
      numero_documento: e.numero_documento,
    }));
  }

  saveSnapshot(source: SnapshotSource, userId: number = this.currentUserId() ?? 0): NoveltySnapshot | null {
    const effectiveUserId = userId || this.currentUserId();
    if (effectiveUserId == null) return null;
    const snapshot: NoveltySnapshot = {
      generated_at: new Date().toISOString(),
      employees: this.toSnapshotEmployees(source.employees),
      types: source.types.map((t) => ({
        id_tipo_novedad: t.id_tipo_novedad,
        codigo: t.codigo,
        nombre: t.nombre,
        requiere_fecha_fin: t.requiere_fecha_fin,
        requiere_soporte: t.requiere_soporte,
        es_incapacidad: t.es_incapacidad,
        activo: t.activo,
      })),
      eps: source.eps.map((e) => ({
        id_entidad_seguridad_social: e.id_entidad_seguridad_social,
        tipo: e.tipo,
        nombre: e.nombre,
        codigo: e.codigo ?? null,
      })),
    };
    try {
      localStorage.setItem(offlineSnapshotKey(effectiveUserId), JSON.stringify(snapshot));
    } catch {
      throw new Error('No fue posible guardar los catálogos offline en este dispositivo.');
    }
    return snapshot;
  }

  getSnapshot(userId: number = this.currentUserId() ?? 0): NoveltySnapshot | null {
    const effectiveUserId = userId || this.currentUserId();
    if (effectiveUserId == null) return null;
    try {
      const raw = localStorage.getItem(offlineSnapshotKey(effectiveUserId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as NoveltySnapshot;
      if (
        !parsed ||
        typeof parsed.generated_at !== 'string' ||
        !Array.isArray(parsed.employees) ||
        !Array.isArray(parsed.types) ||
        !Array.isArray(parsed.eps)
      ) {
        localStorage.removeItem(offlineSnapshotKey(effectiveUserId));
        return null;
      }
      return parsed;
    } catch {
      try {
        localStorage.removeItem(offlineSnapshotKey(effectiveUserId));
      } catch {
        // sin almacenamiento disponible
      }
      return null;
    }
  }

  clearSnapshot(userId: number = this.currentUserId() ?? 0): void {
    const effectiveUserId = userId || this.currentUserId();
    if (effectiveUserId == null) return;
    try {
      localStorage.removeItem(offlineSnapshotKey(effectiveUserId));
    } catch {
      // sin almacenamiento disponible
    }
  }

  isSnapshotStale(snapshot: NoveltySnapshot, now: number = Date.now()): boolean {
    const generated = new Date(snapshot.generated_at).getTime();
    return Number.isNaN(generated) || now - generated > SNAPSHOT_STALE_MS;
  }

  /**
   * Refresca el snapshot online. Si la red falla no escribe nada,
   * por lo que el snapshot previo se conserva intacto.
   */
  refreshSnapshot(userId?: number): Observable<NoveltySnapshot> {
    const effectiveUserId = userId ?? this.currentUserId();
    return forkJoin({
      types: this.noveltyApi.types(),
      employees: this.employeesApi.listEmployees({ estado_empleado: 'ACTIVO' }),
      eps: this.catalogs.getSocialSecurityEntities('EPS'),
    }).pipe(
      map((r) => {
        const saved = this.saveSnapshot(r, effectiveUserId ?? 0);
        if (!saved) throw new Error('Sin sesión activa para guardar el snapshot.');
        return saved;
      }),
    );
  }

  // ---------- outbox ----------

  getOutbox(userId?: number): OutboxItem[] {
    const effectiveUserId = userId ?? this.currentUserId();
    return effectiveUserId == null ? [] : this.readOutbox(effectiveUserId);
  }

  pendingCount(userId?: number): number {
    return this.getOutbox(userId).length;
  }

  enqueue(kind: OutboxItemKind, payload: OutboxPayload, userId?: number): OutboxItem {
    const effectiveUserId = userId ?? this.currentUserId();
    if (effectiveUserId == null) {
      throw new Error('Sin sesión activa para guardar el registro local.');
    }
    const clientUuid = payload.client_uuid || generateUuid();
    const capturedAt = payload.captured_at || new Date().toISOString();
    const enriched: OutboxPayload = {
      ...payload,
      client_uuid: clientUuid,
      captured_at: capturedAt,
      device_id: payload.device_id || this.deviceId(),
    };
    const items = this.readOutboxStrict(effectiveUserId);
    const existing = items.find((i) => i.client_uuid === clientUuid);
    if (existing) return existing;
    const item: OutboxItem = {
      client_uuid: clientUuid,
      kind,
      payload: enriched,
      captured_at: capturedAt,
      status: 'PENDIENTE',
      attempts: 0,
      last_error: null,
    };
    this.writeOutbox(effectiveUserId, [...items, item]);
    this.publishPending(effectiveUserId);
    return item;
  }

  discard(clientUuid: string, userId?: number): void {
    const effectiveUserId = userId ?? this.currentUserId();
    if (effectiveUserId == null) return;
    const items = this.readOutboxStrict(effectiveUserId).filter((i) => i.client_uuid !== clientUuid);
    this.writeOutbox(effectiveUserId, items);
    this.publishPending(effectiveUserId);
  }

  /** Reintenta un ítem: si estaba en conflicto vuelve a PENDIENTE y se dispara la sync. */
  retry(clientUuid: string, userId?: number): Promise<void> {
    const effectiveUserId = userId ?? this.currentUserId();
    if (effectiveUserId != null) {
      const items = this.readOutboxStrict(effectiveUserId).map((i) =>
        i.client_uuid === clientUuid && i.status === 'CONFLICTO'
          ? { ...i, status: 'PENDIENTE' as const, last_error: null }
          : i,
      );
      this.writeOutbox(effectiveUserId, items);
      this.publishPending(effectiveUserId);
    }
    return this.sync();
  }

  loadForCurrentUser(): OutboxItem[] {
    const userId = this.currentUserId();
    if (userId == null) {
      this.loadedUserId = null;
      this.itemsState.set([]);
      this.connectivity.setSyncState({ kind: 'idle', pending: 0, conflicts: 0, synced: 0, total: 0, message: null });
      return [];
    }
    this.loadedUserId = userId;
    const items = this.readOutbox(userId);
    this.itemsState.set(items);
    this.publishPending(userId, true);
    return items;
  }

  /**
   * Sincroniza FIFO, un ítem a la vez, releyendo localStorage antes de escribir.
   * 0/5xx detiene el lote (queda pausado), 401 pausa hasta el re-login,
   * 422 (y demás 4xx) marca CONFLICTO y continúa con el resto.
   */
  sync(): Promise<void> {
    const userId = this.currentUserId();
    if (this.syncPromise) {
      const activeSync = this.syncPromise;
      if (this.syncUserId === userId) return activeSync;
      return activeSync.then(() => this.currentUserId() === userId ? this.sync() : undefined);
    }
    const promise = this.runSync().finally(() => {
      if (this.syncPromise === promise) {
        this.syncPromise = null;
        this.syncUserId = null;
        this.syncInProgress = false;
      }
    });
    this.syncPromise = promise;
    this.syncUserId = userId;
    return promise;
  }

  private async runSync(): Promise<void> {
    const userId = this.currentUserId();
    if (userId == null) {
      this.itemsState.set([]);
      this.loadedUserId = null;
      return;
    }
    if (this.loadedUserId !== userId) {
      this.loadedUserId = userId;
      this.itemsState.set(this.readOutbox(userId));
    } else {
      this.itemsState.set(this.readOutbox(userId));
    }

    if (!this.connectivity.online()) {
      this.publishPending(userId);
      return;
    }

    const pendingAtStart = this.readOutbox(userId).filter((i) => i.status === 'PENDIENTE');
    if (pendingAtStart.length === 0) {
      this.publishPending(userId);
      return;
    }

    let total = pendingAtStart.length;
    let synced = 0;
    let stoppedMessage: string | null = null;
    let sessionExpired = false;
    this.syncInProgress = true;
    this.publish('syncing', userId, synced, total);

    try {
      for (;;) {
        if (this.currentUserId() !== userId) break;
        const current = this.readOutbox(userId);
        const item = current.find((i) => i.status === 'PENDIENTE');
        if (!item) break;
        total = Math.max(total, synced + current.filter((i) => i.status === 'PENDIENTE' || i.status === 'CONFLICTO').length);

        this.writeOutbox(
          userId,
          current.map((i) =>
            i.client_uuid === item.client_uuid ? { ...i, attempts: i.attempts + 1, last_error: null } : i,
          ),
        );
        this.publish('syncing', userId, synced, total);

        try {
          if (item.kind === 'DISABILITY') {
            await firstValueFrom(this.noveltyApi.createDisability(item.payload as DisabilityPayload));
          } else {
            await firstValueFrom(this.noveltyApi.create(item.payload as NoveltyPayload));
          }
        } catch (error) {
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          const currentUserId = this.currentUserId();
          if (currentUserId !== userId && currentUserId != null) break;
          if (status === 401) {
            this.updateItem(userId, item.client_uuid, (currentItem) => ({
              ...currentItem,
              last_error: apiErrorMessage(error, 'Sesión vencida.'),
            }));
            stoppedMessage = 'Sesión vencida: la sincronización se reanudará al iniciar sesión.';
            sessionExpired = currentUserId == null;
            break;
          }
          if (currentUserId !== userId) break;
          if (status === 0 || status >= 500) {
            this.updateItem(userId, item.client_uuid, (currentItem) => ({
              ...currentItem,
              last_error: apiErrorMessage(error, 'Sin conexión con el servidor.'),
            }));
            stoppedMessage = 'Sincronización pausada: se reintentará al recuperar la conexión.';
            break;
          }
          this.updateItem(userId, item.client_uuid, (currentItem) => ({
            ...currentItem,
            status: 'CONFLICTO',
            last_error: apiErrorMessage(error, 'El servidor rechazó el registro.'),
          }));
          this.publish('syncing', userId, synced, total);
          continue;
        }

        // ACK: solo ahora sale de la cola (releyendo localStorage).
        this.writeOutbox(
          userId,
          this.readOutbox(userId).filter((i) => i.client_uuid !== item.client_uuid),
        );
        synced += 1;
        if (this.currentUserId() !== userId) break;
        this.publish('syncing', userId, synced, total);
      }
    } catch (error) {
      stoppedMessage = apiErrorMessage(error, 'No fue posible guardar el estado de sincronización local.');
    } finally {
      this.syncInProgress = false;
    }

    if (this.currentUserId() !== userId) {
      if (sessionExpired && this.currentUserId() == null) {
        this.connectivity.setSyncState({
          kind: 'paused',
          pending: 0,
          conflicts: 0,
          synced: 0,
          total: 0,
          message: stoppedMessage,
        });
      }
      return;
    }
    const remaining = this.readOutbox(userId);
    const pending = remaining.filter((i) => i.status === 'PENDIENTE').length;
    const conflicts = remaining.filter((i) => i.status === 'CONFLICTO').length;
    if (stoppedMessage) {
      this.connectivity.setSyncState({ kind: 'paused', pending, conflicts, synced, total, message: stoppedMessage });
    } else if (conflicts > 0) {
      this.connectivity.setSyncState({ kind: 'conflict', pending, conflicts, synced, total, message: null });
    } else if (synced > 0) {
      this.connectivity.setSyncState({ kind: 'completed', pending, conflicts, synced, total, message: null });
    } else {
      this.publish('idle', userId, 0, 0);
    }
  }

  // ---------- internos ----------

  private readOutbox(userId: number): OutboxItem[] {
    try {
      return this.readOutboxStrict(userId);
    } catch {
      return [];
    }
  }

  private readOutboxStrict(userId: number): OutboxItem[] {
    const raw = localStorage.getItem(offlineOutboxKey(userId));
    if (!raw) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('La cola local está dañada y no se puede modificar sin riesgo de pérdida.');
    }
    if (!Array.isArray(parsed) || !parsed.every(isOutboxItem)) {
      throw new Error('La cola local contiene registros dañados y no se puede modificar sin riesgo de pérdida.');
    }
    return parsed;
  }

  private writeOutbox(userId: number, items: OutboxItem[]): void {
    try {
      localStorage.setItem(offlineOutboxKey(userId), JSON.stringify(items));
    } catch {
      throw new Error('No fue posible guardar el registro en este dispositivo.');
    }
    if (userId === this.currentUserId()) {
      this.loadedUserId = userId;
      this.itemsState.set(items);
    }
  }

  private updateItem(userId: number, clientUuid: string, update: (item: OutboxItem) => OutboxItem): void {
    const items = this.readOutbox(userId).map((i) => (i.client_uuid === clientUuid ? update(i) : i));
    this.writeOutbox(userId, items);
  }

  private publishPending(userId: number, force = false): void {
    if (userId !== this.currentUserId()) return;
    if (this.syncInProgress && !force) return;
    const items = this.readOutbox(userId);
    const pending = items.filter((i) => i.status === 'PENDIENTE').length;
    const conflicts = items.filter((i) => i.status === 'CONFLICTO').length;
    const kind: SyncUiKind = pending > 0 ? 'pending' : conflicts > 0 ? 'conflict' : 'idle';
    this.connectivity.setSyncState({ kind, pending, conflicts, synced: 0, total: pending, message: null });
  }

  private publish(kind: SyncUiKind, userId: number, synced: number, total: number): void {
    if (userId !== this.currentUserId()) return;
    const items = this.readOutbox(userId);
    const pending = items.filter((i) => i.status === 'PENDIENTE').length;
    const conflicts = items.filter((i) => i.status === 'CONFLICTO').length;
    this.connectivity.setSyncState({ kind, pending, conflicts, synced, total, message: null });
  }
}

function isOutboxItem(value: unknown): value is OutboxItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<OutboxItem>;
  return (
    typeof item.client_uuid === 'string' &&
    item.client_uuid.length > 0 &&
    (item.kind === 'GENERAL' || item.kind === 'DISABILITY') &&
    !!item.payload &&
    typeof item.payload === 'object' &&
    (item.status === 'PENDIENTE' || item.status === 'CONFLICTO') &&
    typeof item.captured_at === 'string' &&
    item.captured_at.length > 0 &&
    typeof item.attempts === 'number' &&
    Number.isInteger(item.attempts) &&
    item.attempts >= 0 &&
    (typeof item.last_error === 'string' || item.last_error === null)
  );
}

export function generateUuid(): string {
  const cryptoObject = globalThis.crypto as Crypto | undefined;
  if (cryptoObject?.randomUUID) return cryptoObject.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
