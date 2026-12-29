import { Injectable, inject, signal } from '@angular/core';
import { Employee } from '../models/api.models';
import {
  DashboardLatestEvaluation,
  EvaluationDetail,
  EvaluationEmployee,
  EvaluationLabor,
  EvaluationList,
  EvaluationManagementPanel,
  EvaluationScoreInput,
} from '../models/evaluation.models';
import {
  EvaluationOfflineCache,
  EvaluationOutboxItem,
  EvaluationOutboxKind,
  SyncUiKind,
  isTempEvaluationId,
  offlineEvalCacheKey,
  offlineEvalOutboxKey,
} from '../models/offline.models';
import { ConnectivityStatusService } from './connectivity-status.service';

const MODULE = 'evaluaciones';

function emptyCache(): EvaluationOfflineCache {
  return {
    generated_at: new Date(0).toISOString(),
    list: [],
    details: {},
    labors: [],
    availableEmployees: {},
    panels: {},
    latest: null,
  };
}

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Almacén local y cola FIFO de evaluaciones. No inyecta HttpClient (evita ciclo
 * de dependencias con authInterceptor); la sincronización vive en
 * OfflineEvaluationService.
 */
@Injectable({ providedIn: 'root' })
export class OfflineEvaluationStore {
  private readonly connectivity = inject(ConnectivityStatusService);

  private readonly itemsState = signal<EvaluationOutboxItem[]>([]);
  readonly items = this.itemsState.asReadonly();

  private loadedUserId: number | null = null;
  private syncInProgress = false;

  currentUserId(): number | null {
    try {
      const raw = localStorage.getItem('auth_user');
      if (!raw) return null;
      const user = JSON.parse(raw) as { id_usuario?: number };
      return typeof user.id_usuario === 'number' ? user.id_usuario : null;
    } catch {
      return null;
    }
  }

  availableEmployeesKey(id: number, filters: { id_area?: number | null; id_cargo?: number | null } = {}): string {
    return `${id}:${filters.id_area ?? ''}:${filters.id_cargo ?? ''}`;
  }

  // ---------- caché ----------

  readCache(userId?: number): EvaluationOfflineCache {
    const effective = userId ?? this.currentUserId();
    if (effective == null) return emptyCache();
    try {
      const raw = localStorage.getItem(offlineEvalCacheKey(effective));
      if (!raw) return emptyCache();
      const parsed = JSON.parse(raw) as Partial<EvaluationOfflineCache>;
      return {
        generated_at: parsed.generated_at ?? new Date(0).toISOString(),
        list: Array.isArray(parsed.list) ? parsed.list : [],
        details: parsed.details && typeof parsed.details === 'object' ? parsed.details : {},
        labors: Array.isArray(parsed.labors) ? parsed.labors : [],
        availableEmployees:
          parsed.availableEmployees && typeof parsed.availableEmployees === 'object' ? parsed.availableEmployees : {},
        panels: parsed.panels && typeof parsed.panels === 'object' ? parsed.panels : {},
        latest: parsed.latest ?? null,
      };
    } catch {
      return emptyCache();
    }
  }

  writeCache(cache: EvaluationOfflineCache, userId?: number): void {
    const effective = userId ?? this.currentUserId();
    if (effective == null) return;
    try {
      localStorage.setItem(offlineEvalCacheKey(effective), JSON.stringify(cache));
    } catch {
      // sin almacenamiento disponible: se conserva el último estado en memoria
    }
  }

  updateCache(mutate: (cache: EvaluationOfflineCache) => void, userId?: number): EvaluationOfflineCache {
    const cache = this.readCache(userId);
    mutate(cache);
    cache.generated_at = new Date().toISOString();
    this.writeCache(cache, userId);
    return cache;
  }

  /** Guarda respuestas GET exitosas para poder consultarlas sin conexión. */
  cacheGet(path: string, query: string, data: unknown, userId: number): void {
    if (data === undefined || data === null) return;
    if (path === '' && Array.isArray(data)) {
      this.updateCache((c) => { c.list = data as EvaluationList[]; }, userId);
      return;
    }
    if (path === '/labors/catalog' && Array.isArray(data)) {
      this.updateCache((c) => { c.labors = data as EvaluationLabor[]; }, userId);
      return;
    }
    if (path === '/dashboard/latest') {
      this.updateCache((c) => { c.latest = data as DashboardLatestEvaluation | null; }, userId);
      return;
    }
    const panelMatch = /^\/(\d+)\/management-panel$/.exec(path);
    if (panelMatch) {
      const key = panelMatch[1];
      this.updateCache((c) => { c.panels[key] = data as EvaluationManagementPanel; }, userId);
      return;
    }
    const availableMatch = /^\/(\d+)\/available-employees$/.exec(path);
    if (availableMatch && Array.isArray(data)) {
      const id = Number(availableMatch[1]);
      const params = new URLSearchParams(query);
      const area = params.get('id_area');
      const cargo = params.get('id_cargo');
      const filters = {
        id_area: area ? Number(area) : null,
        id_cargo: cargo ? Number(cargo) : null,
      };
      this.updateCache((c) => {
        c.availableEmployees[this.availableEmployeesKey(id, filters)] = data as Employee[];
      }, userId);
      return;
    }
    const detailMatch = /^\/(-?\d+)$/.exec(path);
    if (detailMatch && typeof data === 'object' && 'evaluation' in data) {
      const key = detailMatch[1];
      const detail = data as EvaluationDetail;
      this.updateCache((c) => {
        c.details[key] = detail;
        const index = c.list.findIndex((e) => e.id_evaluacion === detail.evaluation?.id_evaluacion);
        if (detail.evaluation && index >= 0) c.list[index] = detail.evaluation;
        else if (detail.evaluation) c.list = [detail.evaluation, ...c.list.filter((e) => e.id_evaluacion !== detail.evaluation.id_evaluacion)];
      }, userId);
    }
  }

  // ---------- outbox ----------

  getOutbox(userId?: number): EvaluationOutboxItem[] {
    const effective = userId ?? this.currentUserId();
    return effective == null ? [] : this.readOutbox(effective);
  }

  readOutbox(userId: number): EvaluationOutboxItem[] {
    try {
      const raw = localStorage.getItem(offlineEvalOutboxKey(userId));
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.every(isOutboxItem)) return [];
      return parsed;
    } catch {
      return [];
    }
  }

  writeOutbox(items: EvaluationOutboxItem[], userId: number): void {
    try {
      localStorage.setItem(offlineEvalOutboxKey(userId), JSON.stringify(items));
    } catch {
      throw new Error('No fue posible guardar la evaluación en este dispositivo.');
    }
    if (userId === this.currentUserId()) {
      this.loadedUserId = userId;
      this.itemsState.set(items);
    }
  }

  enqueue(
    kind: EvaluationOutboxKind,
    evaluationId: number,
    payload: Record<string, unknown>,
    userId?: number,
  ): EvaluationOutboxItem {
    const effective = userId ?? this.currentUserId();
    if (effective == null) {
      throw new Error('Sin sesión activa para guardar la evaluación localmente.');
    }
    const items = this.readOutbox(effective);
    const existing = items.find((i) => i.client_uuid === payload['client_uuid']);
    if (existing) return existing;
    const item: EvaluationOutboxItem = {
      client_uuid: typeof payload['client_uuid'] === 'string' ? payload['client_uuid'] : uuid(),
      kind,
      evaluation_id: evaluationId,
      payload,
      captured_at: new Date().toISOString(),
      status: 'PENDIENTE',
      attempts: 0,
      last_error: null,
    };
    this.writeOutbox([...items, item], effective);
    this.publishPending(effective);
    return item;
  }

  remove(clientUuid: string, userId: number): void {
    this.writeOutbox(
      this.readOutbox(userId).filter((i) => i.client_uuid !== clientUuid),
      userId,
    );
    this.publishPending(userId);
  }

  updateItem(userId: number, clientUuid: string, update: (item: EvaluationOutboxItem) => EvaluationOutboxItem): void {
    this.writeOutbox(
      this.readOutbox(userId).map((i) => (i.client_uuid === clientUuid ? update(i) : i)),
      userId,
    );
  }

  /**
   * Sustituye un ID temporal (negativo) por el ID real devuelto por el servidor
   * en la cola y en el caché, para que las operaciones encoladas posteriormente
   * sigan apuntando a la misma evaluación.
   */
  remapTempId(tempId: number, realId: number, userId: number): void {
    const items = this.readOutbox(userId).map((i) => ({
      ...i,
      evaluation_id: i.evaluation_id === tempId ? realId : i.evaluation_id,
    }));
    this.writeOutbox(items, userId);

    this.updateCache((cache) => {
      const index = cache.list.findIndex((e) => e.id_evaluacion === tempId);
      if (index >= 0) {
        cache.list[index] = { ...cache.list[index], id_evaluacion: realId };
      }
      const detail = cache.details[String(tempId)];
      if (detail) {
        delete cache.details[String(tempId)];
        cache.details[String(realId)] = {
          ...detail,
          evaluation: { ...detail.evaluation, id_evaluacion: realId },
          employees: detail.employees.map((e) => ({ ...e, id_evaluacion: realId })),
        };
      }
      const panel = cache.panels[String(tempId)];
      if (panel) {
        delete cache.panels[String(tempId)];
        cache.panels[String(realId)] = { ...panel, evaluation: { ...panel.evaluation, id_evaluacion: realId } };
      }
      for (const [key, list] of Object.entries(cache.availableEmployees)) {
        if (key.startsWith(`${tempId}:`)) {
          delete cache.availableEmployees[key];
          cache.availableEmployees[realId + key.slice(String(tempId).length)] = list;
        }
      }
    }, userId);
  }

  // ---------- mutaciones optimistas locales ----------

  private nextTempId(userId: number): number {
    const existing = new Set([
      ...this.readCache(userId).list.map((e) => e.id_evaluacion),
      ...this.readOutbox(userId).map((i) => i.evaluation_id),
    ]);
    let candidate = -Date.now();
    while (existing.has(candidate)) candidate -= 1;
    return candidate;
  }

  applyCreate(payload: Record<string, unknown>, userId: number): EvaluationList {
    const created: EvaluationList = {
      id_evaluacion: this.nextTempId(userId),
      anio: Number(payload['anio'] ?? new Date().getFullYear()),
      numero_semana: Number(payload['numero_semana'] ?? 1),
      nombre_semana: (payload['nombre_semana'] as string | null) ?? null,
      fecha_inicio: String(payload['fecha_inicio'] ?? ''),
      fecha_fin: (payload['fecha_fin'] as string | null) ?? null,
      estado: 'BORRADOR',
      observaciones: (payload['observaciones'] as string | null) ?? null,
    };
    this.updateCache((cache) => {
      cache.list = [created, ...cache.list.filter((e) => e.id_evaluacion !== created.id_evaluacion)];
      cache.details[String(created.id_evaluacion)] = { evaluation: created, employees: [] };
    }, userId);
    return created;
  }

  private ensureDetail(id: number, userId: number): EvaluationDetail {
    const cache = this.readCache(userId);
    const key = String(id);
    if (cache.details[key]) return cache.details[key];
    const evaluation =
      cache.list.find((e) => e.id_evaluacion === id) ??
      ({
        id_evaluacion: id,
        anio: new Date().getFullYear(),
        numero_semana: 1,
        fecha_inicio: '',
        estado: 'BORRADOR',
      } as EvaluationList);
    return { evaluation, employees: [] };
  }

  applyAddEmployee(id: number, employeeId: number, observaciones: string | null, userId: number): EvaluationEmployee {
    const cache = this.readCache(userId);
    const allKnown = Object.values(cache.availableEmployees).flat();
    const found = allKnown.find((e) => e.id_empleado === employeeId);
    const created: EvaluationEmployee = {
      id_evaluacion_empleado: -Date.now(),
      id_evaluacion: id,
      id_empleado: employeeId,
      estado_evaluacion: 'ACTIVO',
      observaciones,
      numero_documento: found?.numero_documento,
      nombres: found?.nombres,
      apellidos: found?.apellidos,
      empleado: found
        ? `${found.nombres ?? ''} ${found.apellidos ?? ''}`.trim() || undefined
        : undefined,
      detalles: [],
    };
    this.updateCache((c) => {
      const detail = this.ensureDetail(id, userId);
      const current = c.details[String(id)] ?? detail;
      const without = current.employees.filter((e) => e.id_empleado !== employeeId);
      c.details[String(id)] = { ...current, employees: [...without, created] };
    }, userId);
    return created;
  }

  applyAddAll(
    id: number,
    filters: { id_area?: number | null; id_cargo?: number | null },
    userId: number,
  ): EvaluationEmployee[] {
    const key = this.availableEmployeesKey(id, filters);
    const candidates: Employee[] = this.readCache(userId).availableEmployees[key] ?? [];
    const added: EvaluationEmployee[] = [];
    this.updateCache((c) => {
      const detail = c.details[String(id)] ?? this.ensureDetail(id, userId);
      const existing = new Set(detail.employees.map((e) => e.id_empleado));
      candidates.forEach((emp) => {
        if (existing.has(emp.id_empleado)) return;
        const row: EvaluationEmployee = {
          id_evaluacion_empleado: -Date.now() - added.length,
          id_evaluacion: id,
          id_empleado: emp.id_empleado,
          estado_evaluacion: 'ACTIVO',
          numero_documento: emp.numero_documento,
          nombres: emp.nombres,
          apellidos: emp.apellidos,
          empleado: `${emp.nombres ?? ''} ${emp.apellidos ?? ''}`.trim(),
          detalles: [],
        };
        added.push(row);
        existing.add(emp.id_empleado);
      });
      c.details[String(id)] = { ...detail, employees: [...detail.employees, ...added] };
    }, userId);
    return added;
  }

  applyRemoveEmployee(id: number, employeeId: number, userId: number): void {
    this.updateCache((c) => {
      const detail = c.details[String(id)];
      if (detail) {
        c.details[String(id)] = {
          ...detail,
          employees: detail.employees.filter((e) => e.id_empleado !== employeeId),
        };
      }
    }, userId);
  }

  applySaveScores(id: number, scores: EvaluationScoreInput[], userId: number): void {
    this.updateCache((c) => {
      const detail = c.details[String(id)];
      if (!detail) return;
      c.details[String(id)] = {
        ...detail,
        employees: detail.employees.map((emp) => {
          const own = scores.filter((s) => s.id_empleado === emp.id_empleado);
          if (!own.length) return emp;
          const detalles = [...(emp.detalles ?? [])];
          own.forEach((score) => {
            const index = detalles.findIndex((d) => d.id_evaluacion_labor === score.id_evaluacion_labor);
            const updated = {
              id_empleado: emp.id_empleado,
              id_evaluacion_labor: score.id_evaluacion_labor,
              valor_obtenido: score.valor_obtenido,
              valor_maximo: score.valor_maximo ?? null,
            };
            if (index >= 0) detalles[index] = { ...detalles[index], ...updated };
            else detalles.push(updated);
          });
          return { ...emp, detalles };
        }),
      };
    }, userId);
  }

  applyDelete(id: number, userId: number): void {
    this.updateCache((c) => {
      c.list = c.list.filter((e) => e.id_evaluacion !== id);
      delete c.details[String(id)];
      delete c.panels[String(id)];
      for (const key of Object.keys(c.availableEmployees)) {
        if (key.startsWith(`${id}:`)) delete c.availableEmployees[key];
      }
    }, userId);
  }

  // ---------- publicación a la pill global ----------

  setSyncInProgress(value: boolean): void {
    this.syncInProgress = value;
  }

  publishPending(userId?: number | null, force = false): void {
    const effective = userId ?? this.currentUserId();
    if (effective == null || effective !== this.currentUserId()) return;
    if (this.syncInProgress && !force) return;
    const items = this.readOutbox(effective);
    const pending = items.filter((i) => i.status === 'PENDIENTE').length;
    const conflicts = items.filter((i) => i.status === 'CONFLICTO').length;
    const kind: SyncUiKind = pending > 0 ? 'pending' : conflicts > 0 ? 'conflict' : 'idle';
    this.connectivity.setModuleState(MODULE, { kind, pending, conflicts, synced: 0, total: pending, message: null });
  }

  publish(kind: SyncUiKind, userId: number, synced: number, total: number, message: string | null = null): void {
    if (userId !== this.currentUserId()) return;
    const items = this.readOutbox(userId);
    this.connectivity.setModuleState(MODULE, {
      kind,
      pending: items.filter((i) => i.status === 'PENDIENTE').length,
      conflicts: items.filter((i) => i.status === 'CONFLICTO').length,
      synced,
      total,
      message,
    });
  }

  loadForCurrentUser(): EvaluationOutboxItem[] {
    const userId = this.currentUserId();
    if (userId == null) {
      this.loadedUserId = null;
      this.itemsState.set([]);
      this.connectivity.setModuleState(MODULE, {
        kind: 'idle', pending: 0, conflicts: 0, synced: 0, total: 0, message: null,
      });
      return [];
    }
    this.loadedUserId = userId;
    const items = this.readOutbox(userId);
    this.itemsState.set(items);
    this.publishPending(userId, true);
    return items;
  }
}

function isOutboxItem(value: unknown): value is EvaluationOutboxItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<EvaluationOutboxItem>;
  return (
    typeof item.client_uuid === 'string' &&
    typeof item.kind === 'string' &&
    typeof item.evaluation_id === 'number' &&
    !!item.payload &&
    typeof item.captured_at === 'string' &&
    (item.status === 'PENDIENTE' || item.status === 'CONFLICTO') &&
    typeof item.attempts === 'number'
  );
}

export { isTempEvaluationId };
