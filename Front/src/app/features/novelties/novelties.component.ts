import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Novelty, NoveltyFilters, NoveltyType } from '../../core/models/novelty.models';
import { NoveltyService } from '../../core/services/novelty.service';
import { AuthService } from '../../core/services/auth.service';
import { OfflineNoveltyService } from '../../core/services/offline-novelty.service';
import { ConnectivityStatusService } from '../../core/services/connectivity-status.service';
import { apiErrorMessage } from '../../shared/api-error';
import { FeedbackDialogComponent } from '../../shared/feedback-dialog.component';
@Component({
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, FeedbackDialogComponent],
  template: ` <section class="page-header">
      <div>
        <p class="eyebrow">Talento humano</p>
        <h1>Novedades e inactividades</h1>
        <p class="muted">Incapacidades, permisos, llamados de atención y suspensiones.</p>
      </div>
      <div class="row-actions">
        <button class="btn secondary" (click)="exportTracking()" [disabled]="exporting()">
          {{ exporting() ? 'Exportando...' : 'Exportar seguimiento de incapacidades' }}
        </button>
        @if (auth.hasPermission('NOVEDADES_CREAR')) {
          <a class="btn primary" routerLink="/admin/novelties/create">Registrar novedad</a>
        }
      </div>
    </section>
    @if (localSaved()) {
      <p class="notice success" role="status">Registro guardado en este dispositivo y pendiente de sincronización.</p>
    }
    @if (offline.items().length > 0) {
      <section class="panel">
        <h2>Registros locales</h2>
        <p class="muted">Estos registros todavía no aparecen en la tabla del servidor.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Tipo</th><th>Empleado</th><th>Capturado</th><th>Estado</th><th>Detalle</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              @for (item of offline.items(); track item.client_uuid) {
                <tr>
                  <td>{{ item.kind === 'DISABILITY' ? 'Incapacidad' : 'Novedad general' }}</td>
                  <td>{{ localEmployee(item.payload.employee_id) }}</td>
                  <td>{{ item.captured_at | date: 'short' }}</td>
                  <td>{{ item.status }}</td>
                  <td>{{ item.last_error || '—' }}</td>
                  <td class="row-actions">
                    <button class="btn small secondary" type="button" (click)="retry(item.client_uuid)">Reintentar</button>
                    <button class="btn small ghost" type="button" (click)="discard(item.client_uuid)">Descartar</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
    <section class="panel">
      <form class="filters" (ngSubmit)="load()">
        <label
          >Buscar empleado<input
            name="search"
            [(ngModel)]="search"
            placeholder="Nombre o documento" /></label
        ><label
          >Tipo<select name="type" [(ngModel)]="filters.type">
            <option value="">Todos</option>
            @for (t of types(); track t.codigo) {
              <option [value]="t.codigo">{{ t.nombre }}</option>
            }
          </select></label
        ><label
          >Estado<select name="status" [(ngModel)]="filters.status">
            <option value="">Todos</option>
            <option>REGISTRADA</option>
            <option>VALIDADA</option>
            <option>CERRADA</option>
            <option>ANULADA</option>
          </select></label
        ><label>Desde<input type="date" name="date_from" [(ngModel)]="filters.date_from" /></label
        ><label>Hasta<input type="date" name="date_to" [(ngModel)]="filters.date_to" /></label>
        <div class="filter-actions">
          <button class="btn secondary">Filtrar</button
          ><button class="btn ghost" type="button" (click)="clear()">Limpiar</button>
        </div>
      </form>
      @if (error()) {
        <app-feedback-dialog type="error" [message]="error()" (closed)="error.set('')" />
      }
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Empleado</th>
              <th>Tipo</th>
              <th>Periodo</th>
              <th>Días</th>
              <th>Motivo / diagnóstico</th>
              <th>Soportes</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (n of visible(); track n.id_novedad) {
              <tr>
                <td>
                  <strong>{{ n.nombre_completo }}</strong
                  ><br /><small>{{ n.numero_documento }}</small>
                </td>
                <td>{{ n.tipo_novedad }}</td>
                <td>{{ n.fecha_inicio }}<br />{{ n.fecha_fin || 'Sin fecha final' }}</td>
                <td>{{ n.numero_dias }}</td>
                <td>{{ n.diagnostico || n.motivo || '—' }}</td>
                <td>{{ n.total_evidencias || 0 }}</td>
                <td>
                  <span
                    class="badge"
                    [class.success]="n.estado === 'VALIDADA' || n.estado === 'CERRADA'"
                    [class.danger]="n.estado === 'ANULADA'"
                    >{{ n.estado }}</span
                  >
                </td>
                <td>
                  <a class="btn small ghost" [routerLink]="['/admin/novelties', n.id_novedad]"
                    >Ver</a
                  >
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="8" class="empty">
                  {{ loading() ? 'Cargando...' : 'No hay novedades.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>`,
})
export class NoveltiesComponent implements OnInit {
  auth = inject(AuthService);
  private api = inject(NoveltyService);
  readonly offline = inject(OfflineNoveltyService);
  private readonly connectivity = inject(ConnectivityStatusService);
  types = signal<NoveltyType[]>([]);
  items = signal<Novelty[]>([]);
  localSaved = signal(false);
  loading = signal(false);
  exporting = signal(false);
  error = signal('');
  search = '';
  filters: NoveltyFilters = { type: '', status: '', date_from: '', date_to: '' };
  ngOnInit() {
    this.localSaved.set(typeof window !== 'undefined' && window.history.state?.localSaved === true);
    this.offline.loadForCurrentUser();
    void this.offline.sync().catch(() => undefined);
    if (this.connectivity.online()) {
      void Promise.all([
        import('./novelty-form.component'),
        import('./novelty-detail.component'),
      ]).catch(() => {
        this.error.set('No fue posible preparar los módulos de Novedades para uso offline.');
      });
      this.offline.refreshSnapshot().subscribe({
        next: (snapshot) => this.types.set(snapshot.types),
        error: () => this.types.set(this.offline.getSnapshot()?.types ?? []),
      });
    } else {
      this.types.set(this.offline.getSnapshot()?.types ?? []);
    }
    this.load();
  }
  visible() {
    const q = this.search.trim().toLowerCase();
    return this.items().filter(
      (n) => !q || n.nombre_completo.toLowerCase().includes(q) || n.numero_documento.includes(q),
    );
  }
  load() {
    this.loading.set(true);
    this.error.set('');
    this.api
      .list(this.filters)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (v) => this.items.set(v),
        error: (e) => this.error.set(apiErrorMessage(e, 'No fue posible consultar las novedades.')),
      });
  }
  exportTracking() {
    this.exporting.set(true);
    this.error.set('');
    this.api
      .exportDisabilityTracking({
        date_from: this.filters.date_from,
        date_to: this.filters.date_to,
      })
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `seguimiento_incapacidades_${new Date().toISOString().slice(0, 10)}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (e) => this.error.set(apiErrorMessage(e, 'No fue posible exportar el seguimiento.')),
      });
  }
  clear() {
    this.search = '';
    this.filters = { type: '', status: '', date_from: '', date_to: '' };
    this.load();
  }
  retry(clientUuid: string): void {
    void this.offline.retry(clientUuid).catch(() => undefined);
  }
  discard(clientUuid: string): void {
    if (!window.confirm('¿Descartar explícitamente este registro local?')) return;
    try {
      this.offline.discard(clientUuid);
    } catch (e) {
      this.error.set(apiErrorMessage(e, 'No fue posible descartar el registro local.'));
    }
  }
  localEmployee(employeeId?: number): string {
    if (employeeId == null) return 'Empleado sin identificar';
    const employee = this.offline.getSnapshot()?.employees.find((candidate) => candidate.id_empleado === employeeId);
    return employee
      ? `${employee.nombre_completo} — ${employee.numero_documento}`
      : `Empleado #${employeeId}`;
  }
}
