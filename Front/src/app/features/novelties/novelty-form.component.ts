import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, finalize } from 'rxjs';
import { Employee, SocialSecurityEntity } from '../../core/models/api.models';
import { DisabilityPayload, NoveltyPayload, NoveltyType } from '../../core/models/novelty.models';
import { SnapshotEmployee } from '../../core/models/offline.models';
import { AuthService } from '../../core/services/auth.service';
import { NoveltyService } from '../../core/services/novelty.service';
import { EmployeeService } from '../../core/services/employee.service';
import { CatalogService } from '../../core/services/catalog.service';
import { ConnectivityStatusService } from '../../core/services/connectivity-status.service';
import { OfflineNoveltyService, generateUuid } from '../../core/services/offline-novelty.service';
import { apiErrorMessage } from '../../shared/api-error';
import { FeedbackDialogComponent } from '../../shared/feedback-dialog.component';
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, FeedbackDialogComponent],
  template: ` <section class="page-header">
      <div>
        <p class="eyebrow">Novedades</p>
        <h1>Registrar novedad</h1>
        <p class="muted">Selecciona el empleado y diligencia la información del caso.</p>
      </div>
      <a class="btn ghost" routerLink="/admin/novelties">Volver</a>
    </section>
    @if (snapshotIsStale()) {
      <p class="notice warning" role="status">
        Los catálogos locales tienen más de 8 horas. Puedes registrar; el servidor validará los datos al sincronizar.
      </p>
    }
    @if (localOnly()) {
      <p class="notice info" role="status">Sin conexión: el registro se guardará en este dispositivo.</p>
    }
    @if (error()) {
      <app-feedback-dialog type="error" [message]="error()" (closed)="error.set('')" />
    }
    <form class="panel" (ngSubmit)="save()">
      <div class="form-grid">
        <label class="form-wide"
          >Buscar empleado<input
            name="search"
            [(ngModel)]="search"
            placeholder="Nombre o documento" /></label
        ><label class="form-wide"
          >Empleado *<select name="employee" required [(ngModel)]="form.employee_id">
            <option [ngValue]="null">Selecciona</option>
            @for (e of filtered(); track e.id_empleado) {
              <option [ngValue]="e.id_empleado">{{ name(e) }} — {{ e.numero_documento }}</option>
            }
          </select></label
        ><label
          >Tipo *<select name="type" required [(ngModel)]="form.type">
            <option value="">Selecciona</option>
            @for (t of types(); track t.codigo) {
              <option [value]="t.codigo">{{ t.nombre }}</option>
            }
          </select></label
        ><label
          >Fecha inicio *<input
            type="date"
            name="start"
            required
            [(ngModel)]="form.start_date" /></label
        ><label>Fecha final<input type="date" name="end" [(ngModel)]="form.end_date" /></label>
        @if (isDisability()) {
          <label
            >Origen *<select name="origin" [(ngModel)]="form.origin">
              <option>ENFERMEDAD_GENERAL</option>
              <option>ACCIDENTE_LABORAL</option>
              <option>ENFERMEDAD_LABORAL</option>
              <option>ACCIDENTE_TRANSITO</option>
              <option>LICENCIA_MATERNIDAD</option>
              <option>LICENCIA_PATERNIDAD</option>
              <option>OTRO</option>
            </select></label
          ><label
            >EPS<select name="eps" [(ngModel)]="form.eps_id">
              <option [ngValue]="null">Sin definir</option>
              @for (e of eps(); track e.id_entidad_seguridad_social) {
                <option [ngValue]="e.id_entidad_seguridad_social">{{ e.nombre }}</option>
              }
            </select></label
          ><label
            >Diagnóstico<input
              name="diagnosis"
              maxlength="500"
              [(ngModel)]="form.diagnosis" /></label
          ><label
            >Código CIE-10<input name="cie" maxlength="20" [(ngModel)]="form.cie10_code" /></label
          ><label
            >Número certificado<input
              name="certificate"
              [(ngModel)]="form.certificate_number" /></label
          ><label>Número radicado<input name="filing" [(ngModel)]="form.filing_number" /></label
          ><label>Entidad emisora<input name="issuer" [(ngModel)]="form.issuer" /></label
          ><label
            >Fecha radicación<input
              type="date"
              name="filingDate"
              [(ngModel)]="form.filing_date" /></label
          ><label class="check"
            ><input type="checkbox" name="extension" [(ngModel)]="form.is_extension" /> Es
            prórroga</label
          >
          @if (form.is_extension) {
            <label
              >Incapacidad origen *<input
                type="number"
                min="1"
                name="source"
                [(ngModel)]="form.source_disability_id"
            /></label>
          }
        } @else {
          <label class="form-wide"
            >Motivo<input name="reason" maxlength="500" [(ngModel)]="form.reason"
          /></label>
        }
        <label class="form-wide"
          >Observaciones<textarea
            rows="4"
            name="observations"
            [(ngModel)]="form.observations"
          ></textarea>
        </label>
      </div>
      <div class="form-actions">
        <a class="btn ghost" routerLink="/admin/novelties">Cancelar</a
        ><button class="btn primary" [disabled]="saving()">
          {{ saving() ? 'Guardando...' : 'Registrar' }}
        </button>
      </div>
    </form>`,
})
export class NoveltyFormComponent implements OnInit {
  private api = inject(NoveltyService);
  private employeesApi = inject(EmployeeService);
  private catalogs = inject(CatalogService);
  private router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly offline = inject(OfflineNoveltyService);
  private readonly connectivity = inject(ConnectivityStatusService);
  types = signal<NoveltyType[]>([]);
  employees = signal<Array<Employee | SnapshotEmployee>>([]);
  eps = signal<SocialSecurityEntity[]>([]);
  snapshotIsStale = signal(false);
  readonly localOnly = computed(() => !this.connectivity.online());
  saving = signal(false);
  error = signal('');
  search = '';
  form: any = {
    employee_id: null,
    type: '',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    origin: 'ENFERMEDAD_GENERAL',
    eps_id: null,
    is_extension: false,
    observations: '',
  };
  ngOnInit() {
    forkJoin({
      types: this.api.types(),
      employees: this.employeesApi.listEmployees({ estado_empleado: 'ACTIVO' }),
      eps: this.catalogs.getSocialSecurityEntities('EPS'),
    }).subscribe({
      next: (r) => {
        this.types.set(r.types);
        this.employees.set(r.employees.sort((a, b) => this.name(a).localeCompare(this.name(b))));
        this.eps.set(r.eps);
        try {
          this.offline.saveSnapshot(r);
        } catch {
          this.error.set('No fue posible guardar los catálogos offline en este dispositivo.');
        }
      },
      error: (e) => {
        if (this.connectivity.online() && !isNetworkError(e)) {
          this.error.set(apiErrorMessage(e, 'No fue posible cargar el formulario.'));
          return;
        }
        this.loadSnapshot();
      },
    });
  }
  private loadSnapshot(): void {
    const snapshot = this.offline.getSnapshot();
    if (!snapshot) {
      this.error.set('No hay catálogos offline. Abre el módulo con internet para prepararlos.');
      return;
    }
    this.types.set(snapshot.types);
    this.employees.set(snapshot.employees);
    this.eps.set(snapshot.eps);
    this.snapshotIsStale.set(this.offline.isSnapshotStale(snapshot));
    this.error.set('');
  }
  name(e: Employee | SnapshotEmployee) {
    return e.nombre_completo || `${'nombres' in e ? e.nombres ?? '' : ''} ${'apellidos' in e ? e.apellidos ?? '' : ''}`.trim();
  }
  filtered() {
    const q = this.search.trim().toLowerCase();
    return this.employees().filter(
      (e) => !q || this.name(e).toLowerCase().includes(q) || e.numero_documento.includes(q),
    );
  }
  isDisability() {
    return this.form.type === 'INCAPACIDAD';
  }
  save() {
    if (!this.form.employee_id || !this.form.type || !this.form.start_date) {
      this.error.set('Empleado, tipo y fecha de inicio son obligatorios.');
      return;
    }
    if (this.isDisability() && !this.form.end_date) {
      this.error.set('La incapacidad requiere fecha final.');
      return;
    }
    if (!this.connectivity.online() && this.isDisability() && this.form.is_extension) {
      this.error.set('No es posible registrar una prórroga de incapacidad sin conexión.');
      return;
    }
    if (this.employees().length === 0 || this.types().length === 0) {
      this.error.set('No hay catálogos offline. Abre el módulo con internet para prepararlos.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const payload = {
      ...this.form,
      client_uuid: generateUuid(),
      captured_at: new Date().toISOString(),
      device_id: this.offline.deviceId(),
    } as NoveltyPayload & Partial<DisabilityPayload>;
    if (!this.connectivity.online()) {
      this.saveLocally(payload);
      return;
    }
    const request = this.isDisability()
      ? this.api.createDisability(payload as DisabilityPayload)
      : this.api.create(payload as NoveltyPayload);
    request
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (r) =>
          this.router.navigate(['/admin/novelties', r.id_novedad], {
            state: { successMessage: 'Novedad registrada correctamente.' },
          }),
        error: (e) => {
          if (isNetworkError(e)) {
            this.saveLocally(payload);
            return;
          }
          this.error.set(apiErrorMessage(e, 'No fue posible registrar la novedad.'));
        },
      });
  }

  private saveLocally(payload: NoveltyPayload & Partial<DisabilityPayload>): void {
    try {
      this.offline.enqueue(this.isDisability() ? 'DISABILITY' : 'GENERAL', payload, this.auth.getCurrentUser()?.id_usuario);
      this.saving.set(false);
      void this.router.navigate(['/admin/novelties'], {
        state: { localSaved: true },
      });
    } catch (e) {
      this.saving.set(false);
      this.error.set(apiErrorMessage(e, 'No fue posible guardar el registro en este dispositivo.'));
    }
  }
}

function isNetworkError(error: unknown): boolean {
  return error instanceof HttpErrorResponse ? error.status === 0 : false;
}
