import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { offlineEvalOutboxKey } from '../models/offline.models';
import { ConnectivityStatusService } from './connectivity-status.service';
import { EvaluationService } from './evaluation.service';
import { OfflineEvaluationService } from './offline-evaluation.service';
import { OfflineEvaluationStore } from './offline-evaluation.store';

const EVALUATIONS_URL = `${environment.apiUrl}/evaluations`;

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // El runner de Angular ya inicializó el entorno de pruebas.
}

function setOnline(value: boolean): void {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value });
}

describe('evaluaciones offline y sincronización', () => {
  let api: EvaluationService;
  let store: OfflineEvaluationStore;
  let offline: OfflineEvaluationService;
  let connectivity: ConnectivityStatusService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    localStorage.setItem('auth_user', JSON.stringify({ id_usuario: 15 }));
    setOnline(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(EvaluationService);
    store = TestBed.inject(OfflineEvaluationStore);
    offline = TestBed.inject(OfflineEvaluationService);
    connectivity = TestBed.inject(ConnectivityStatusService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http?.verify();
    TestBed.resetTestingModule();
    localStorage.clear();
    setOnline(true);
  });

  const payload = {
    anio: 2026,
    numero_semana: 52,
    nombre_semana: 'Semana 52',
    fecha_inicio: '2026-12-21',
    fecha_fin: '2026-12-27',
    observaciones: 'Captura offline',
  };

  it('con navigator.onLine=false no dispara HttpClient y encola la creación local', () => {
    setOnline(false);

    let createdId = 0;
    api.createEvaluation(payload).subscribe((r) => (createdId = r.id_evaluacion));

    expect(createdId).toBeLessThan(0);
    http.expectNone(EVALUATIONS_URL);
    const outbox = store.getOutbox(15);
    expect(outbox.length).toBe(1);
    expect(outbox[0].kind).toBe('EVAL_CREATE');
    expect(outbox[0].status).toBe('PENDIENTE');
    expect(connectivity.syncState().pending).toBe(1);

    // La lista consultada offline incluye la evaluación pendiente.
    let list: unknown[] = [];
    api.getEvaluations().subscribe((r) => (list = r));
    expect(list.length).toBe(1);
    http.expectNone(EVALUATIONS_URL);
  });

  it('captura fallo de red status 0 sin lanzar error al usuario', () => {
    setOnline(true);

    let error: unknown = null;
    let createdId = 0;
    api.createEvaluation(payload).subscribe({
      next: (r) => (createdId = r.id_evaluacion),
      error: (e) => (error = e),
    });

    const req = http.expectOne(EVALUATIONS_URL);
    req.error(new ProgressEvent('error'));

    expect(error).toBeNull();
    expect(createdId).toBeLessThan(0);
    expect(store.getOutbox(15).length).toBe(1);
    expect(connectivity.syncState().pending).toBe(1);
  });

  it('reintenta la cola al recuperar conexión y remapea el ID temporal', async () => {
    setOnline(false);
    let tempId = 0;
    api.createEvaluation(payload).subscribe((r) => (tempId = r.id_evaluacion));
    expect(tempId).toBeLessThan(0);

    setOnline(true);
    const syncPromise = offline.sync();
    const replay = http.expectOne(EVALUATIONS_URL);
    expect(replay.request.method).toBe('POST');
    replay.flush({ success: true, data: { id_evaluacion: 88, ...payload, estado: 'BORRADOR' } });

    await syncPromise;
    const outbox = store.getOutbox(15);
    expect(outbox.length).toBe(0);
    expect(store.readCache(15).list[0].id_evaluacion).toBe(88);
    expect(localStorage.getItem(offlineEvalOutboxKey(15))).not.toContain(String(tempId));
    expect(connectivity.syncState().pending).toBe(0);
  });

  it('encola calificaciones offline y las sincroniza sobre el ID real', async () => {
    store.updateCache((cache) => {
      cache.list = [{ id_evaluacion: 88, anio: 2026, numero_semana: 52, fecha_inicio: '2026-12-21', estado: 'BORRADOR' }];
      cache.details['88'] = { evaluation: cache.list[0], employees: [] };
    }, 15);
    setOnline(false);

    const scores = [{ id_empleado: 5, id_evaluacion_labor: 1, valor_obtenido: 100, valor_maximo: 1000 }];
    api.saveScores(88, scores).subscribe();
    http.expectNone(`${EVALUATIONS_URL}/88/scores`);

    expect(store.getOutbox(15).length).toBe(1);
    expect(store.readCache(15).details['88'].employees.length).toBe(0);

    setOnline(true);
    const syncPromise = offline.sync();
    const replay = http.expectOne(`${EVALUATIONS_URL}/88/scores`);
    expect(replay.request.method).toBe('POST');
    replay.flush({ success: true, data: { scores } });

    await syncPromise;
    expect(store.getOutbox(15).length).toBe(0);
  });

  it('conserva pendientes de otras outboxes al publicar el estado', () => {
    connectivity.setSyncState({
      kind: 'pending', pending: 2, conflicts: 0, synced: 0, total: 2, message: null,
    });
    store.publishPending(15, true);
    expect(connectivity.syncState().pending).toBe(2);
  });
});
