import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { CatalogService } from '../../core/services/catalog.service';
import { ConnectivityStatusService } from '../../core/services/connectivity-status.service';
import { EmployeeService } from '../../core/services/employee.service';
import { NoveltyService } from '../../core/services/novelty.service';
import { OfflineNoveltyService } from '../../core/services/offline-novelty.service';
import { NoveltyFormComponent } from './novelty-form.component';

@Component({ standalone: true, template: '' })
class EmptyRouteComponent {}

describe('NoveltyFormComponent offline capture', () => {
  const snapshot = {
    generated_at: '2026-12-22T00:00:00.000Z',
    employees: [{
      id_empleado: 7,
      nombre_completo: 'Ana Pérez',
      nombres: 'Ana',
      apellidos: 'Pérez',
      numero_documento: '123',
    }],
    types: [{
      id_tipo_novedad: 1,
      codigo: 'INCAPACIDAD',
      nombre: 'Incapacidad',
      requiere_fecha_fin: true,
      requiere_soporte: false,
      es_incapacidad: true,
      activo: true,
    }, {
      id_tipo_novedad: 2,
      codigo: 'PERMISO',
      nombre: 'Permiso',
      requiere_fecha_fin: false,
      requiere_soporte: false,
      es_incapacidad: false,
      activo: true,
    }],
    eps: [{ id_entidad_seguridad_social: 3, tipo: 'EPS', nombre: 'EPS local' }],
  };
  let api: { types: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; createDisability: ReturnType<typeof vi.fn> };
  let offline: {
    saveSnapshot: ReturnType<typeof vi.fn>;
    getSnapshot: ReturnType<typeof vi.fn>;
    isSnapshotStale: ReturnType<typeof vi.fn>;
    enqueue: ReturnType<typeof vi.fn>;
    deviceId: ReturnType<typeof vi.fn>;
  };

  function setup(online: boolean, hasSnapshot = true) {
    api = {
      types: vi.fn().mockReturnValue(online ? of(snapshot.types) : throwError(() => new HttpErrorResponse({ status: 0 }))),
      create: vi.fn().mockReturnValue(of({ id_novedad: 99 })),
      createDisability: vi.fn().mockReturnValue(of({ id_novedad: 100 })),
    };
    offline = {
      saveSnapshot: vi.fn(),
      getSnapshot: vi.fn().mockReturnValue(hasSnapshot ? snapshot : null),
      isSnapshotStale: vi.fn().mockReturnValue(true),
      enqueue: vi.fn(),
      deviceId: vi.fn().mockReturnValue('device-test'),
    };
    TestBed.configureTestingModule({
      imports: [NoveltyFormComponent],
      providers: [
        provideRouter([
          { path: 'admin/novelties', component: EmptyRouteComponent },
          { path: 'admin/novelties/:id', component: EmptyRouteComponent },
        ]),
        { provide: AuthService, useValue: { getCurrentUser: () => ({ id_usuario: 1 }) } },
        { provide: NoveltyService, useValue: api },
        {
          provide: EmployeeService,
          useValue: { listEmployees: vi.fn().mockReturnValue(online
            ? of([{ ...snapshot.employees[0], estado_empleado: 'ACTIVO' }])
            : throwError(() => new HttpErrorResponse({ status: 0 }))) },
        },
        {
          provide: CatalogService,
          useValue: { getSocialSecurityEntities: vi.fn().mockReturnValue(online
            ? of(snapshot.eps)
            : throwError(() => new HttpErrorResponse({ status: 0 }))) },
        },
        { provide: OfflineNoveltyService, useValue: offline },
      ],
    });
    const connectivity = TestBed.inject(ConnectivityStatusService);
    connectivity.setOnline(online);
    const fixture = TestBed.createComponent(NoveltyFormComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, connectivity };
  }

  afterEach(() => TestBed.resetTestingModule());

  it.each([
    ['general', 'PERMISO', 'GENERAL'],
    ['disability', 'INCAPACIDAD', 'DISABILITY'],
  ] as const)('loads the snapshot and queues an offline %s record', (_label, type, kind) => {
    const { fixture, component } = setup(false);
    expect(component.employees()).toHaveLength(1);
    expect(component.snapshotIsStale()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('más de 8 horas');

    component.form.employee_id = 7;
    component.form.type = type;
    component.form.start_date = '2026-12-22';
    if (kind === 'DISABILITY') {
      component.form.end_date = '2026-12-23';
      component.form.origin = 'ENFERMEDAD_GENERAL';
    }
    component.save();

    expect(offline.enqueue).toHaveBeenCalledOnce();
    expect(offline.enqueue.mock.calls[0][0]).toBe(kind);
    expect(offline.enqueue.mock.calls[0][1]).toMatchObject({
      employee_id: 7,
      client_uuid: expect.any(String),
      captured_at: expect.any(String),
      device_id: 'device-test',
    });
    expect(api.create).not.toHaveBeenCalled();
    expect(api.createDisability).not.toHaveBeenCalled();
  });

  it('blocks offline disability extensions without queueing them', () => {
    const { component } = setup(false);
    component.form.employee_id = 7;
    component.form.type = 'INCAPACIDAD';
    component.form.start_date = '2026-12-22';
    component.form.end_date = '2026-12-23';
    component.form.is_extension = true;

    component.save();

    expect(offline.enqueue).not.toHaveBeenCalled();
    expect(component.error()).toContain('prórroga');
  });

  it('explains that the module must be opened online when no snapshot exists', () => {
    const { component } = setup(false, false);
    expect(component.error()).toContain('Abre el módulo con internet');
  });

  it('sends required idempotency metadata with online requests', () => {
    const { component } = setup(true);
    component.form.employee_id = 7;
    component.form.type = 'PERMISO';
    component.form.start_date = '2026-12-22';

    component.save();

    expect(api.create).toHaveBeenCalledOnce();
    expect(api.create.mock.calls[0][0]).toMatchObject({
      client_uuid: expect.any(String),
      captured_at: expect.any(String),
      device_id: 'device-test',
    });
  });

  it('queues an online submission when its POST fails for lack of network', () => {
    const { component } = setup(true);
    api.create.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    component.form.employee_id = 7;
    component.form.type = 'PERMISO';
    component.form.start_date = '2026-12-22';

    component.save();

    expect(api.create).toHaveBeenCalledOnce();
    expect(offline.enqueue).toHaveBeenCalledOnce();
    expect(offline.enqueue.mock.calls[0][1].client_uuid).toBe(api.create.mock.calls[0][0].client_uuid);
  });
});
