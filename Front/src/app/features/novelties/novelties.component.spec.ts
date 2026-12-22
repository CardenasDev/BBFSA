import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityStatusService } from '../../core/services/connectivity-status.service';
import { NoveltyService } from '../../core/services/novelty.service';
import { OfflineNoveltyService } from '../../core/services/offline-novelty.service';
import { NoveltiesComponent } from './novelties.component';

@Component({ standalone: true, template: '' })
class EmptyRouteComponent {}

describe('NoveltiesComponent local tray', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('lists local records and offers explicit retry and discard actions', () => {
    const item = {
      client_uuid: 'uuid-local',
      kind: 'GENERAL',
      payload: { employee_id: 7, type: 'PERMISO', start_date: '2026-12-22' },
      captured_at: '2026-12-22T10:00:00.000Z',
      status: 'CONFLICTO',
      attempts: 1,
      last_error: 'Empleado retirado',
    };
    const offline = {
      items: () => [item],
      loadForCurrentUser: vi.fn(),
      sync: vi.fn().mockResolvedValue(undefined),
      refreshSnapshot: vi.fn().mockReturnValue(of({
        generated_at: '2026-12-22T10:00:00.000Z',
        types: [],
        employees: [{
          id_empleado: 7,
          nombre_completo: 'Ana Pérez',
          numero_documento: '123',
        }],
        eps: [],
      })),
      getSnapshot: vi.fn().mockReturnValue({
        employees: [{ id_empleado: 7, nombre_completo: 'Ana Pérez', numero_documento: '123' }],
        types: [],
        eps: [],
      }),
      retry: vi.fn().mockResolvedValue(undefined),
      discard: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [NoveltiesComponent],
      providers: [
        provideRouter([
          { path: 'admin/novelties', component: EmptyRouteComponent },
          { path: 'admin/novelties/create', component: EmptyRouteComponent },
        ]),
        { provide: AuthService, useValue: { hasPermission: () => true } },
        { provide: NoveltyService, useValue: {
          list: () => of([]),
          exportDisabilityTracking: () => of(new Blob()),
        } },
        { provide: OfflineNoveltyService, useValue: offline },
      ],
    });
    TestBed.inject(ConnectivityStatusService).setOnline(true);
    const fixture = TestBed.createComponent(NoveltiesComponent);
    fixture.detectChanges();

    expect(offline.loadForCurrentUser).toHaveBeenCalledOnce();
    expect(offline.refreshSnapshot).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('Ana Pérez — 123');
    expect(fixture.nativeElement.textContent).toContain('Empleado retirado');

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons.find((button) => button.textContent?.includes('Reintentar'))?.click();
    expect(offline.retry).toHaveBeenCalledWith('uuid-local');

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    buttons.find((button) => button.textContent?.includes('Descartar'))?.click();
    expect(offline.discard).toHaveBeenCalledWith('uuid-local');
  });
});
