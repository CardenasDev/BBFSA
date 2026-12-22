import { SocialSecurityEntity } from './api.models';
import { DisabilityPayload, NoveltyPayload, NoveltyType } from './novelty.models';

/** Empleado recortado para el snapshot offline del formulario de novedades. */
export interface SnapshotEmployee {
  id_empleado: number;
  nombre_completo: string;
  nombres?: string;
  apellidos?: string;
  numero_documento: string;
}

/** Snapshot trimmed de catálogos, guardado por usuario tras visitar Novedades online. */
export interface NoveltySnapshot {
  generated_at: string;
  employees: SnapshotEmployee[];
  types: NoveltyType[];
  eps: SocialSecurityEntity[];
}

export type OutboxItemKind = 'GENERAL' | 'DISABILITY';
export type OutboxItemStatus = 'PENDIENTE' | 'CONFLICTO';

export type OutboxPayload = NoveltyPayload | DisabilityPayload;

/** Registro capturado offline; el payload ya lleva client_uuid/captured_at/device_id. */
export interface OutboxItem {
  client_uuid: string;
  kind: OutboxItemKind;
  payload: OutboxPayload;
  captured_at: string;
  status: OutboxItemStatus;
  attempts: number;
  last_error: string | null;
}

/** Antigüedad máxima orientativa del snapshot antes de avisar (no bloquea). */
export const SNAPSHOT_STALE_MS = 8 * 60 * 60 * 1000;
export const OFFLINE_DEVICE_ID_KEY = 'bbf.offline.device_id';

export function offlineSnapshotKey(userId: number): string {
  return `bbf.offline.snapshot.v1.${userId}`;
}

export function offlineOutboxKey(userId: number): string {
  return `bbf.offline.outbox.v1.${userId}`;
}

export type SyncUiKind = 'idle' | 'pending' | 'syncing' | 'completed' | 'paused' | 'conflict';

/** Estado que la outbox publica a la pill global (ver ConnectivityStatusService). */
export interface SyncUiState {
  kind: SyncUiKind;
  pending: number;
  conflicts: number;
  synced: number;
  total: number;
  message: string | null;
}
