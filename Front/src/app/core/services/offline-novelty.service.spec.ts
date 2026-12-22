import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { CatalogService } from './catalog.service';
import { ConnectivityStatusService } from './connectivity-status.service';
import { EmployeeService } from './employee.service';
import { NoveltyService } from './novelty.service';
import { OfflineNoveltyService, offlineOutboxKey, offlineSnapshotKey } from './offline-novelty.service';

describe('OfflineNoveltyService', () => {
  let userId: number | null = 1;
  let noveltyApi: {
    types: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    createDisability: ReturnType<typeof vi.fn>;
  };
  let employeesApi: { listEmployees: ReturnType<typeof vi.fn> };
  let catalogApi: { getSocialSecurityEntities: ReturnType<typeof vi.fn> };

  function setup(clearStorage = true) {
    if (clearStorage) localStorage.clear();
    userId = 1;
    noveltyApi = {
      types: vi.fn().mockReturnValue(of([
        {
          id_tipo_novedad: 1,
          codigo: 'INCAPACIDAD',
          nombre: 'Incapacidad',
          requiere_fecha_fin: true,
          requiere_soporte: false,
          es_incapacidad: true,
          activo: true,
        },
      ])),
      create: vi.fn().mockReturnValue(of({ id_novedad: 1 })),
      createDisability: vi.fn().mockReturnValue(of({ id_novedad: 2 })),
    };
    employeesApi = {
      listEmployees: vi.fn().mockReturnValue(of([
        {
          id_empleado: 7,
          nombres: 'Ana',
          apellidos: 'Pérez',
          nombre_completo: 'Ana Pérez',
          numero_documento: '123',
          estado_empleado: 'ACTIVO',
          correo: 'no-debe-guardarse@example.test',
        },
      ])),
    };
    catalogApi = {
      getSocialSecurityEntities: vi.fn().mockReturnValue(of([
        { id_entidad_seguridad_social: 3, tipo: 'EPS', nombre: 'EPS local', codigo: 'E1' },
      ])),
    };
    TestBed.configureTestingModule({
      providers: [
        OfflineNoveltyService,
        ConnectivityStatusService,
        { provide: AuthService, useValue: { getCurrentUser: () => userId == null ? null : ({ id_usuario: userId }) } },
        { provide: NoveltyService, useValue: noveltyApi },
        { provide: EmployeeService, useValue: employeesApi },
        { provide: CatalogService, useValue: catalogApi },
      ],
    });
    const service = TestBed.inject(OfflineNoveltyService);
    const connectivity = TestBed.inject(ConnectivityStatusService);
    connectivity.setOnline(true);
    return { service, connectivity };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('stores a trimmed user snapshot and preserves it when refresh fails', async () => {
    const { service } = setup();
    const saved = await firstValueFrom(service.refreshSnapshot());
    const stored = localStorage.getItem(offlineSnapshotKey(1)) ?? '';
    expect(saved.employees[0]).toEqual({
      id_empleado: 7,
      nombre_completo: 'Ana Pérez',
      nombres: 'Ana',
      apellidos: 'Pérez',
      numero_documento: '123',
    });
    expect(stored).not.toContain('correo');

    employeesApi.listEmployees.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })),
    );
    await expect(firstValueFrom(service.refreshSnapshot())).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(localStorage.getItem(offlineSnapshotKey(1))).toBe(stored);
  });

  it('warns only when a snapshot is older than eight hours', () => {
    const { service } = setup();
    const generatedAt = new Date(0).toISOString();
    const snapshotValue = { generated_at: generatedAt, employees: [], types: [], eps: [] };
    expect(service.isSnapshotStale(snapshotValue, 8 * 60 * 60 * 1000)).toBe(false);
    expect(service.isSnapshotStale(snapshotValue, 8 * 60 * 60 * 1000 + 1)).toBe(true);
  });

  it('isolates snapshots and outboxes by user and persists capture metadata', () => {
    const { service } = setup();
    const payload = { employee_id: 7, type: 'PERMISO', start_date: '2026-12-22' };
    service.enqueue('GENERAL', payload, 1);
    service.enqueue('DISABILITY', { ...payload, end_date: '2026-12-23', origin: 'ENFERMEDAD_GENERAL' }, 2);

    expect(service.getOutbox(1)).toHaveLength(1);
    expect(service.getOutbox(2)).toHaveLength(1);
    expect(service.getOutbox(1)[0].payload.client_uuid).toMatch(/^[0-9a-f-]{36}$/i);
    expect(service.getOutbox(1)[0].payload.captured_at).toBeTruthy();
    expect(service.getOutbox(1)[0].payload.device_id).toBeTruthy();
    expect(localStorage.getItem(offlineOutboxKey(1))).not.toBe(localStorage.getItem(offlineOutboxKey(2)));
  });

  it('refuses to overwrite a malformed outbox', () => {
    const { service } = setup();
    localStorage.setItem(offlineOutboxKey(1), '{not-json');

    expect(() => service.enqueue('GENERAL', {
      employee_id: 7,
      type: 'PERMISO',
      start_date: '2026-12-22',
    })).toThrow('cola local está dañada');
    expect(localStorage.getItem(offlineOutboxKey(1))).toBe('{not-json');
  });

  it('does not claim an item was saved when localStorage refuses the write', () => {
    const { service } = setup();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });

    expect(() => service.enqueue('GENERAL', {
      employee_id: 7,
      type: 'PERMISO',
      start_date: '2026-12-22',
    })).toThrow('No fue posible guardar el registro');
    expect(service.getOutbox()).toHaveLength(0);
  });

  it('restores general and disability records from localStorage after service recreation', () => {
    const { service } = setup();
    service.enqueue('GENERAL', { employee_id: 7, type: 'PERMISO', start_date: '2026-12-20' });
    service.enqueue('DISABILITY', {
      employee_id: 7,
      type: 'INCAPACIDAD',
      start_date: '2026-12-21',
      end_date: '2026-12-22',
      origin: 'ENFERMEDAD_GENERAL',
    });

    TestBed.resetTestingModule();
    const reopened = setup(false).service;
    expect(reopened.getOutbox().map((item) => item.kind)).toEqual(['GENERAL', 'DISABILITY']);
  });

  it('continues FIFO after a 422 conflict and removes items only after ACK', async () => {
    const { service, connectivity } = setup();
    const first = service.enqueue('GENERAL', { employee_id: 7, type: 'A', start_date: '2026-12-20' });
    service.enqueue('DISABILITY', {
      employee_id: 7,
      type: 'INCAPACIDAD',
      start_date: '2026-12-21',
      end_date: '2026-12-22',
      origin: 'ENFERMEDAD_GENERAL',
    });
    noveltyApi.create.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, statusText: 'Unprocessable Entity', error: { message: 'Empleado retirado' } })),
    );

    await service.sync();

    expect(noveltyApi.create.mock.calls.map(([payload]) => payload.client_uuid)).toEqual([first.client_uuid]);
    expect(noveltyApi.createDisability).toHaveBeenCalledOnce();
    expect(service.getOutbox()).toHaveLength(1);
    expect(service.getOutbox()[0]).toMatchObject({ client_uuid: first.client_uuid, status: 'CONFLICTO' });
    expect(connectivity.syncState().kind).toBe('conflict');
  });

  it('publishes FIFO progress and completion counts', async () => {
    const { service, connectivity } = setup();
    service.enqueue('GENERAL', { employee_id: 7, type: 'A', start_date: '2026-12-20' });
    service.enqueue('GENERAL', { employee_id: 7, type: 'B', start_date: '2026-12-21' });
    const first = new Subject<{ id_novedad: number }>();
    const second = new Subject<{ id_novedad: number }>();
    noveltyApi.create.mockReturnValueOnce(first).mockReturnValueOnce(second);

    const sync = service.sync();
    expect(connectivity.syncState()).toMatchObject({ kind: 'syncing', synced: 0, total: 2 });
    first.next({ id_novedad: 1 });
    first.complete();
    await Promise.resolve();
    await Promise.resolve();
    expect(connectivity.syncState()).toMatchObject({ kind: 'syncing', synced: 1, total: 2 });
    second.next({ id_novedad: 2 });
    second.complete();
    await sync;

    expect(connectivity.syncState()).toMatchObject({ kind: 'completed', synced: 2, total: 2 });
  });

  it.each([0, 401, 503])('pauses the FIFO batch on HTTP %i without dropping records', async (status) => {
    const { service, connectivity } = setup();
    service.enqueue('GENERAL', { employee_id: 7, type: 'A', start_date: '2026-12-20' });
    service.enqueue('GENERAL', { employee_id: 7, type: 'B', start_date: '2026-12-21' });
    noveltyApi.create.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status, statusText: 'Request failed' })),
    );

    await service.sync();

    expect(noveltyApi.create).toHaveBeenCalledOnce();
    expect(service.getOutbox()).toHaveLength(2);
    expect(service.getOutbox().every((item) => item.status === 'PENDIENTE')).toBe(true);
    expect(connectivity.syncState().kind).toBe('paused');
  });

  it('resumes a queued item after a 401 and the same user logs in again', async () => {
    const { service, connectivity } = setup();
    service.enqueue('GENERAL', { employee_id: 7, type: 'A', start_date: '2026-12-20' });
    noveltyApi.create.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Unauthenticated' })),
    );

    const expiredSessionSync = service.sync();
    userId = null;
    await expiredSessionSync;
    expect(connectivity.syncState().kind).toBe('paused');
    expect(connectivity.syncState().pending).toBe(0);
    expect(service.getOutbox(1)).toHaveLength(1);

    userId = 1;
    service.loadForCurrentUser();
    await service.sync();

    expect(service.getOutbox()).toHaveLength(0);
    expect(noveltyApi.create).toHaveBeenCalledTimes(2);
  });

  it('stops the old user batch when identity changes during a request', async () => {
    const { service, connectivity } = setup();
    const first = new Subject<{ id_novedad: number }>();
    service.enqueue('GENERAL', { employee_id: 7, type: 'A', start_date: '2026-12-20' });
    service.enqueue('GENERAL', { employee_id: 7, type: 'B', start_date: '2026-12-21' });
    noveltyApi.create.mockReturnValueOnce(first);

    const sync = service.sync();
    expect(noveltyApi.create).toHaveBeenCalledOnce();
    userId = 2;
    service.loadForCurrentUser();
    first.next({ id_novedad: 1 });
    first.complete();
    await sync;

    expect(noveltyApi.create).toHaveBeenCalledOnce();
    expect(service.getOutbox(1)).toHaveLength(1);
    expect(service.getOutbox(2)).toHaveLength(0);
    expect(connectivity.syncState().pending).toBe(0);
    expect(connectivity.syncState().kind).toBe('idle');
  });

  it('starts the new user batch after an older user request settles', async () => {
    const { service } = setup();
    const first = new Subject<{ id_novedad: number }>();
    const oldFirst = service.enqueue('GENERAL', { employee_id: 7, type: 'A', start_date: '2026-12-20' });
    const oldSecond = service.enqueue('GENERAL', { employee_id: 7, type: 'B', start_date: '2026-12-21' });
    noveltyApi.create.mockReturnValueOnce(first).mockReturnValue(of({ id_novedad: 2 }));

    const oldSync = service.sync();
    userId = 2;
    const newItem = service.enqueue('GENERAL', { employee_id: 8, type: 'C', start_date: '2026-12-22' });
    service.loadForCurrentUser();
    const newSync = service.sync();
    first.next({ id_novedad: 1 });
    first.complete();
    await Promise.all([oldSync, newSync]);

    expect(noveltyApi.create.mock.calls.map(([payload]) => payload.client_uuid)).toEqual([
      oldFirst.client_uuid,
      newItem.client_uuid,
    ]);
    expect(service.getOutbox(1).map((item) => item.client_uuid)).toEqual([oldSecond.client_uuid]);
    expect(service.getOutbox(2)).toHaveLength(0);
  });

  it('reuses the same UUID after a lost response and syncs FIFO on retry', async () => {
    const { service } = setup();
    const first = service.enqueue('GENERAL', { employee_id: 7, type: 'A', start_date: '2026-12-20' });
    const second = service.enqueue('GENERAL', { employee_id: 7, type: 'B', start_date: '2026-12-21' });
    noveltyApi.create
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Offline' })))
      .mockReturnValue(of({ id_novedad: 10 }));

    await service.sync();
    expect(service.getOutbox()).toHaveLength(2);
    await service.sync();

    expect(noveltyApi.create.mock.calls.map(([payload]) => payload.client_uuid)).toEqual([
      first.client_uuid,
      first.client_uuid,
      second.client_uuid,
    ]);
    expect(service.getOutbox()).toHaveLength(0);
  });
});
