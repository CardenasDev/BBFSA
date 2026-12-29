import { Injectable, computed, signal } from '@angular/core';
import { SyncUiKind, SyncUiState } from '../models/offline.models';

/** Cambios mayores que re-expanden la pill una vez si estaba colapsada. */
const MAJOR_KINDS: readonly SyncUiKind[] = ['completed', 'paused', 'conflict'];

/**
 * Estado global de conectividad y de sincronización para la pill.
 * No conoce módulos ni navega: solo publica señales que la pill pinta.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityStatusService {
  private readonly onlineState = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  private readonly syncStateInternal = signal<SyncUiState>({
    kind: 'idle',
    pending: 0,
    conflicts: 0,
    synced: 0,
    total: 0,
    message: null,
  });
  private readonly collapsedState = signal(false);
  /** Estado por módulo con outbox (novedades, evaluaciones) para no sobrescribirse entre sí. */
  private readonly moduleStates = signal<Record<string, SyncUiState>>({});

  readonly online = this.onlineState.asReadonly();
  readonly syncState = this.syncStateInternal.asReadonly();
  readonly collapsed = this.collapsedState.asReadonly();

  /** Ítems locales sin ACK: pendientes + en conflicto. */
  readonly pendingTotal = computed(() => this.syncStateInternal().pending + this.syncStateInternal().conflicts);

  readonly syncing = computed(() => this.syncStateInternal().kind === 'syncing');

  readonly visible = computed(() => {
    const state = this.syncStateInternal();
    return !this.onlineState() || state.kind !== 'idle' || state.pending > 0 || state.conflicts > 0;
  });

  readonly message = computed(() => {
    const state = this.syncStateInternal();
    if (state.message) return state.message;
    switch (state.kind) {
      case 'syncing':
        return `Sincronizando… ${state.synced} de ${state.total}`;
      case 'completed':
        return state.conflicts > 0
          ? `Sincronización completada con ${state.conflicts} conflicto(s)`
          : 'Sincronización completada';
      case 'paused':
        return 'Sincronización pausada. Se reintentará al recuperar la conexión.';
      case 'conflict':
        return `${state.conflicts} registro(s) con conflicto`;
      case 'pending':
        return this.onlineState()
          ? `${state.pending + state.conflicts} registro(s) pendiente(s) de sincronización`
          : `Sin conexión · ${state.pending + state.conflicts} registro(s) pendiente(s)`;
      default:
        return this.onlineState() ? '' : 'Sin conexión';
    }
  });

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      window.addEventListener('beforeunload', this.handleBeforeUnload);
    }
  }

  private readonly handleOnline = (): void => this.onlineState.set(true);
  private readonly handleOffline = (): void => this.onlineState.set(false);

  private readonly handleBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (this.pendingTotal() > 0 || this.syncing()) {
      event.preventDefault();
      event.returnValue = '';
    }
  };

  /** Permite fijar la conectividad (la usan los listeners online/offline y las pruebas). */
  setOnline(online: boolean): void {
    this.onlineState.set(online);
  }

  /**
   * Publica el progreso de la outbox. Un cambio mayor (terminada/pausada/conflicto)
   * re-expande la pill una sola vez si el usuario la había colapsado.
   * Compatibilidad: la outbox de Novedades sigue usando esta firma (módulo 'novedades').
   */
  setSyncState(next: SyncUiState): void {
    this.setModuleState('novedades', next);
  }

  /** Publica el progreso de un módulo y agrega los contadores de todas las outboxes. */
  setModuleState(source: string, next: SyncUiState): void {
    this.moduleStates.update((current) => ({ ...current, [source]: next }));

    const states = Object.values(this.moduleStates());
    const aggregate: SyncUiState = {
      kind: 'idle',
      pending: states.reduce((sum, s) => sum + s.pending, 0),
      conflicts: states.reduce((sum, s) => sum + s.conflicts, 0),
      synced: states.reduce((sum, s) => sum + s.synced, 0),
      total: states.reduce((sum, s) => sum + s.total, 0),
      message: states.find((s) => s.message)?.message ?? null,
    };
    const priority: SyncUiKind[] = ['syncing', 'paused', 'conflict', 'completed', 'pending'];
    aggregate.kind = priority.find((kind) => states.some((s) => s.kind === kind)) ?? 'idle';

    const previous = this.syncStateInternal();
    this.syncStateInternal.set(aggregate);
    if (MAJOR_KINDS.includes(aggregate.kind) && previous.kind !== aggregate.kind && this.collapsedState()) {
      this.collapsedState.set(false);
    }
    if (aggregate.kind === 'idle' && aggregate.pending === 0 && aggregate.conflicts === 0) {
      this.collapsedState.set(false);
    }
  }

  /** Limpia el estado acumulado (útil al cerrar sesión o cambiar de usuario). */
  resetModules(): void {
    this.moduleStates.set({});
    this.syncStateInternal.set({ kind: 'idle', pending: 0, conflicts: 0, synced: 0, total: 0, message: null });
  }

  collapse(): void {
    this.collapsedState.set(true);
  }

  expand(): void {
    this.collapsedState.set(false);
  }

  toggleCollapsed(): void {
    this.collapsedState.update((value) => !value);
  }
}
