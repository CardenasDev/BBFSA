import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, map, of } from 'rxjs';
import { Area, Employee, EmployeeFilters, Position } from '../../core/models/api.models';
import { EvaluationEmployee, EvaluationLabor, EvaluationScoreInput } from '../../core/models/evaluation.models';
import { CatalogService } from '../../core/services/catalog.service';
import { EvaluationService } from '../../core/services/evaluation.service';
import { EmployeeService } from '../../core/services/employee.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (detail(); as d) {
      <header class="page-header">
        <div>
          <h1>Evaluación semana {{ d.evaluation.numero_semana }} · {{ d.evaluation.anio }}</h1>
          <p>{{ d.evaluation.fecha_inicio }} a {{ d.evaluation.fecha_fin || '-' }} · {{ d.evaluation.estado }}</p>
        </div>
        <div class="header-actions">
          <button class="btn" (click)="goPanel()">Panel gerencial</button>
          <button class="btn primary" (click)="save()" [disabled]="saving() || touchedCount() === 0">
            @if (saving()) { <span class="spinner"></span> Guardando... } @else { Guardar cambios }
          </button>
        </div>
      </header>

      @if (message()) { <div class="notice ok">{{ message() }}</div> }
      @if (error()) { <div class="notice bad">{{ error() }}</div> }

      <section class="toolbar card">
        <!-- Selectores de Área y Cargo ocultos para captura directa de Cultivo / Operario de Cultivo -->
        <div class="filter-group hidden-filter" [hidden]="true" style="display: none !important;">
          <label for="filter-area">Área:</label>
          <select
            id="filter-area"
            class="filter-select"
            [ngModel]="selectedAreaId()"
            (ngModelChange)="onAreaChange($event)"
          >
            <option [ngValue]="null">Todas las áreas</option>
            @for (area of areas(); track area.id_area) {
              <option [ngValue]="area.id_area">{{ area.nombre }}</option>
            }
          </select>
        </div>

        <div class="filter-group hidden-filter" [hidden]="true" style="display: none !important;">
          <label for="filter-cargo">Cargo:</label>
          <select
            id="filter-cargo"
            class="filter-select"
            [ngModel]="selectedCargoId()"
            (ngModelChange)="onCargoChange($event)"
          >
            <option [ngValue]="null">Todos los cargos</option>
            @for (cargo of cargos(); track cargo.id_cargo) {
              <option [ngValue]="cargo.id_cargo">{{ cargo.nombre }}</option>
            }
          </select>
        </div>

        <div class="employee-autocomplete">
          <input
            type="text"
            placeholder="Buscar empleado por nombre o documento..."
            [value]="employeeSearch()"
            [disabled]="employeesLoading()"
            (input)="employeeSearch.set($any($event.target).value); selectedEmployeeId = null; employeeDropdownOpen.set(true)"
            (focus)="employeeDropdownOpen.set(true)"
            (blur)="closeEmployeeDropdown()"
          />
          @if (employeeDropdownOpen()) {
            <div class="dropdown">
              @for (e of filteredAvailableEmployees(); track e.id_empleado) {
                <button type="button" class="dropdown-item" (mousedown)="selectEmployee(e)">
                  {{ e.numero_documento }} - {{ e.nombres }} {{ e.apellidos }}
                  @if (e.cargo || e.area) {
                    <small class="emp-meta">({{ e.area || 'Sin área' }} · {{ e.cargo || 'Sin cargo' }})</small>
                  }
                </button>
              } @empty {
                <div class="dropdown-empty">{{ employeesLoading() ? 'Cargando empleados...' : 'No hay empleados disponibles.' }}</div>
              }
            </div>
          }
        </div>
        <button class="btn" (click)="addEmployee()" [disabled]="!selectedEmployeeId || adding()">Agregar empleado</button>
        <button class="btn success" (click)="addAllActive()" [disabled]="addingAll()">
          @if (addingAll()) { <span class="spinner"></span> Agregando... } @else { Agregar todos los activos }
        </button>
        <span class="hint">Cambios pendientes: {{ touchedCount() }}</span>
      </section>

      <section class="card table-wrap">
        @if (loading()) {
          <p>Cargando matriz...</p>
        } @else {
          <table>
            <thead>
              <tr>
                <th>Empleado</th>
                @for (labor of labors(); track labor.id_evaluacion_labor) {
                  <th>{{ labor.nombre }}<br /><small>Máx. {{ maxFor(labor) }}</small></th>
                }
                <th>Total semana / Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (emp of d.employees; track emp.id_evaluacion_empleado) {
                <tr>
                  <td>
                    <strong>{{ emp.empleado || (emp.nombres + ' ' + emp.apellidos) }}</strong>
                    <div class="doc">{{ emp.numero_documento }}</div>
                  </td>
                  @for (labor of labors(); track labor.id_evaluacion_labor) {
                    <td>
                      <input
                        type="number"
                        min="0"
                        [max]="maxFor(labor)"
                        [ngModel]="cellValue(emp.id_empleado, labor.id_evaluacion_labor)"
                        (ngModelChange)="setCell(emp.id_empleado, labor.id_evaluacion_labor, $event, maxFor(labor))"
                      />
                    </td>
                  }
                  <td class="total">
                    <div class="total-value">{{ rowTotal(emp.id_empleado) }}</div>
                    @if (rowStatus(emp.id_empleado) !== '') {
                      <span class="badge" [ngClass]="statusClass(rowStatus(emp.id_empleado))">{{ rowStatus(emp.id_empleado) }}</span>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td [attr.colspan]="labors().length + 2">
                  No hay empleados asignados a esta evaluación.
                </td></tr>
              }
            </tbody>
          </table>
        }
      </section>
    } @else if (loading()) {
      <p>Cargando evaluación...</p>
    } @else if (error()) {
      <div class="notice bad">{{ error() }}</div>
    }
  `,
  styles: [`
    :host { display:block; }
    .page-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; gap:12px; flex-wrap:wrap; }
    .header-actions { display:flex; gap:8px; }
    .card { background:#fff; border:1px solid #dce5e1; border-radius:14px; padding:16px; margin-bottom:16px; }
    .toolbar { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
    .hidden-filter, .filter-group[hidden] { display: none !important; }
    .filter-group { display:flex; align-items:center; gap:6px; }
    .filter-group label { font-size:0.85rem; font-weight:600; color:#405048; white-space:nowrap; }
    .filter-select { padding:7px 10px; border:1px solid #cbd8d2; border-radius:8px; background:#fff; font-size:0.88rem; min-width:150px; color:#1e2d27; }
    .filter-select:focus { outline:none; border-color:#08745b; }
    .employee-autocomplete { position:relative; width:320px; }
    .employee-autocomplete input { width:100%; padding:8px; border:1px solid #cbd8d2; border-radius:8px; }
    .dropdown { position:absolute; top:100%; left:0; right:0; max-height:240px; overflow:auto; background:#fff; border:1px solid #cbd8d2; border-radius:8px; margin-top:4px; z-index:20; box-shadow:0 8px 20px rgba(0,0,0,.08); }
    .dropdown-item { display:block; width:100%; text-align:left; padding:8px 10px; border:0; background:#fff; cursor:pointer; }
    .dropdown-item:hover { background:#eef7f3; }
    .dropdown-empty { padding:10px; color:#607068; }
    .emp-meta { color:#607068; font-size:0.75rem; margin-left:6px; }
    table { width:100%; border-collapse:collapse; }
    th,td { padding:10px; border-bottom:1px solid #e4ebe7; text-align:left; vertical-align:top; }
    th small { color:#607068; font-weight:400; }
    input { width:78px; padding:6px; border:1px solid #cbd8d2; border-radius:7px; }
    .total { font-weight:800; }
    .total-value { margin-bottom:4px; }
    .badge { padding:4px 10px; border-radius:999px; font-size:.8rem; font-weight:700; display:inline-block; }
    .badge.excelente { background:#0f9d58; color:#fff; box-shadow:0 0 0 2px #c8f0d8; }
    .badge.cumplimiento { background:#e7f7ef; color:#08745b; }
    .badge.falta { background:#fff7e6; color:#8a5a00; }
    .badge.llamado { background:#fff0f0; color:#a11; }
    .doc { color:#607068; font-size:.8rem; }
    .btn { padding:8px 12px; border:1px solid #cbd8d2; border-radius:8px; background:#fff; cursor:pointer; }
    .btn.primary { background:#08745b; color:#fff; border-color:#08745b; }
    .btn.success { background:#08745b; color:#fff; border-color:#08745b; }
    .btn:disabled { opacity:.6; cursor:not-allowed; }
    .hint { color:#607068; }
    .notice { padding:10px; margin:10px 0; border-radius:8px; }
    .notice.ok { background:#e7f7ef; }
    .notice.bad { background:#fff0f0; color:#a11; }
    .table-wrap { overflow:auto; }
    .spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.45); border-top-color:#fff; border-radius:50%; animation:spin .75s linear infinite; margin-right:6px; vertical-align:-2px; }
    @keyframes spin { to { transform:rotate(360deg);} }
  `],
})
export class EvaluationDetailComponent implements OnInit {
  private readonly api = inject(EvaluationService);
  private readonly employeesApi = inject(EmployeeService);
  private readonly catalogService = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  id = Number(this.route.snapshot.paramMap.get('id'));

  detail = signal<any>(null);
  labors = signal<EvaluationLabor[]>([]);
  areas = signal<Area[]>([]);
  cargos = signal<Position[]>([]);
  availableEmployees = signal<Employee[]>([]);
  readonly employeesLoading = signal(false);
  selectedAreaId = signal<number | null>(null);
  selectedCargoId = signal<number | null>(null);
  selectedEmployeeId: number | null = null;

  loading = signal(false);
  saving = signal(false);
  adding = signal(false);
  addingAll = signal(false);
  error = signal('');
  message = signal('');

  values = signal<Record<string, number | null>>({});
  touched = new Set<string>();

  employeeSearch = signal('');
  employeeDropdownOpen = signal(false);

  filteredAvailableEmployees = computed(() => {
    const query = this.employeeSearch().trim().toLowerCase();
    const areaId = this.selectedAreaId();
    const cargoId = this.selectedCargoId();
    let employees = this.availableEmployees() || [];

    if (areaId != null) {
      employees = employees.filter((emp: any) => emp.id_area === areaId);
    }
    if (cargoId != null) {
      employees = employees.filter((emp: any) => emp.id_cargo === cargoId);
    }

    if (!query) return employees;
    return employees.filter((emp: any) => {
      const name = `${emp.nombres || ''} ${emp.apellidos || ''}`.toLowerCase();
      const document = String(emp.numero_documento || '').toLowerCase();
      return name.includes(query) || document.includes(query);
    });
  });

  ngOnInit(): void {
    this.load();
    this.initFiltersAndEmployees();
  }

  private initFiltersAndEmployees(): void {
    forkJoin({
      areas: this.catalogService.getAreas(),
      positions: this.catalogService.getPositions(),
    }).subscribe({
      next: ({ areas, positions }) => {
        this.areas.set(areas);
        this.cargos.set(positions);

        // Identificar ID por defecto para Área: "Cultivo"
        const cultivoArea = areas.find((a) =>
          this.normalizeText(a.nombre) === 'cultivo'
        );
        if (cultivoArea) {
          this.selectedAreaId.set(cultivoArea.id_area);
        }

        // Identificar ID por defecto para Cargo: "Operario de Cultivo"
        const operarioCargo = positions.find((p) => {
          const norm = this.normalizeText(p.nombre);
          return norm === 'operario de cultivo' || norm.includes('operario de cultivo');
        });
        if (operarioCargo) {
          this.selectedCargoId.set(operarioCargo.id_cargo);
        }

        // Cargar empleados disponibles aplicando los filtros por defecto
        this.loadAvailableEmployees();
      },
      error: () => {
        this.loadAvailableEmployees();
      },
    });
  }

  private normalizeText(text?: string | null): string {
    return (text || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  selectEmployee(emp: any): void {
    this.selectedEmployeeId = emp.id_empleado;
    this.employeeSearch.set(`${emp.numero_documento} - ${emp.nombres} ${emp.apellidos}`);
    this.employeeDropdownOpen.set(false);
  }

  onAreaChange(areaId: number | null): void {
    const val = areaId === null || areaId === undefined || isNaN(Number(areaId)) ? null : Number(areaId);
    this.selectedAreaId.set(val);
    this.selectedEmployeeId = null;
    this.employeeSearch.set('');
    this.loadAvailableEmployees();
  }

  onCargoChange(cargoId: number | null): void {
    const val = cargoId === null || cargoId === undefined || isNaN(Number(cargoId)) ? null : Number(cargoId);
    this.selectedCargoId.set(val);
    this.selectedEmployeeId = null;
    this.employeeSearch.set('');
    this.loadAvailableEmployees();
  }

  loadAvailableEmployees(): void {
    const areaId = this.selectedAreaId();
    const cargoId = this.selectedCargoId();

    this.employeesLoading.set(true);

    this.api
      .getAvailableEmployees(this.id, { id_area: areaId, id_cargo: cargoId })
      .pipe(
        // Fallback: lista general filtrada de activos, excluyendo ya asignados.
        catchError(() =>
          this.employeesApi
            .listEmployees({
              estado_empleado: 'ACTIVO',
              id_area: areaId,
              id_cargo: cargoId,
            } as EmployeeFilters)
            .pipe(
              map((rows) => {
                const assignedIds = new Set(
                  (this.detail()?.employees || []).map((e: EvaluationEmployee) => e.id_empleado),
                );
                return rows.filter((e) => !assignedIds.has(e.id_empleado));
              }),
              // Último recurso: 401/500 u otros errores -> arreglo vacío (la UI no se congela).
              catchError(() => of([] as Employee[])),
            ),
        ),
        finalize(() => this.employeesLoading.set(false)),
      )
      .subscribe({
        next: (rows) => this.availableEmployees.set(rows),
        error: () => this.availableEmployees.set([]),
      });
  }

  closeEmployeeDropdown(): void {
    setTimeout(() => this.employeeDropdownOpen.set(false), 150);
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.getEvaluationDetail(this.id).subscribe({
      next: (d) => {
        this.detail.set(d);
        this.values.set(this.buildValues(d.employees || []));
        this.touched.clear();
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e?.error?.message || 'No fue posible consultar la evaluación.');
      },
    });
    this.api.getLaborsCatalog().subscribe({
      next: (rows) => this.labors.set(rows),
      error: () => this.labors.set([]),
    });
  }

  private buildValues(employees: EvaluationEmployee[]): Record<string, number | null> {
    const result: Record<string, number | null> = {};
    employees.forEach((emp) => {
      (emp.detalles || []).forEach((det) => {
        result[`${emp.id_empleado}-${det.id_evaluacion_labor}`] = det.valor_obtenido ?? null;
      });
    });
    return result;
  }

  cellValue(employeeId: number, laborId: number): number | null {
    return this.values()[`${employeeId}-${laborId}`] ?? null;
  }

  setCell(employeeId: number, laborId: number, value: any, max: number): void {
    const key = `${employeeId}-${laborId}`;
    const numeric = value === '' || value == null ? null : Number(value);
    if (numeric != null && numeric < 0) return;
    this.values.update((current) => ({ ...current, [key]: numeric }));
    this.touched.add(key);
  }

  rowTotal(employeeId: number): number {
    return this.labors().reduce((sum, labor) => {
      const value = this.cellValue(employeeId, labor.id_evaluacion_labor);
      return sum + (Number(value) || 0);
    }, 0);
  }

  rowStatus(employeeId: number): string | number {
    return calculateEmployeeTotalStatus(this.rowTotal(employeeId));
  }

  statusClass(status: string | number): string {
    if (status === 'EXCELENTE') return 'excelente';
    if (status === 100 || status === '100') return 'cumplimiento';
    if (status === 'FALTA') return 'falta';
    if (status === 'LLAMADO DE ATENCION') return 'llamado';
    return '';
  }

  maxFor(labor: EvaluationLabor): number {
    return Number(labor.ponderacion_maxima_default ?? labor.ponderacion_maxima ?? 0);
  }

  touchedCount(): number {
    return this.touched.size;
  }

  addEmployee(): void {
    if (!this.selectedEmployeeId) return;
    this.adding.set(true);
    this.error.set('');
    this.message.set('');
    this.api.addEmployee(this.id, this.selectedEmployeeId).subscribe({
      next: () => {
        this.adding.set(false);
        this.selectedEmployeeId = null;
        this.employeeSearch.set('');
        this.message.set('Empleado agregado correctamente.');
        this.load();
        this.loadAvailableEmployees();
      },
      error: (e) => {
        this.adding.set(false);
        this.error.set(e?.error?.message || 'No fue posible agregar el empleado.');
      },
    });
  }

  addAllActive(): void {
    this.addingAll.set(true);
    this.error.set('');
    this.message.set('');
    const filters = {
      id_area: this.selectedAreaId(),
      id_cargo: this.selectedCargoId(),
    };
    this.api.addAllActiveEmployees(this.id, filters).subscribe({
      next: (result) => {
        this.addingAll.set(false);
        this.message.set(result.mensaje || 'Empleados activos procesados.');
        this.load();
        this.loadAvailableEmployees();
      },
      error: (e) => {
        this.addingAll.set(false);
        this.error.set(e?.error?.message || 'No fue posible agregar los empleados activos.');
      },
    });
  }

  save(): void {
    const d = this.detail();
    if (!d) return;
    const scores: EvaluationScoreInput[] = [];
    d.employees.forEach((emp: EvaluationEmployee) => {
      this.labors().forEach((labor) => {
        const key = `${emp.id_empleado}-${labor.id_evaluacion_labor}`;
        if (this.touched.has(key)) {
          scores.push({
            id_empleado: emp.id_empleado,
            id_evaluacion_labor: labor.id_evaluacion_labor,
            valor_obtenido: this.cellValue(emp.id_empleado, labor.id_evaluacion_labor) ?? 0,
            valor_maximo: this.maxFor(labor),
          });
        }
      });
    });

    if (!scores.length) {
      this.message.set('No hay cambios pendientes por guardar.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    this.api.saveScores(this.id, scores).subscribe({
      next: () => {
        this.saving.set(false);
        this.touched.clear();
        this.message.set('Calificaciones guardadas correctamente.');
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e?.error?.message || 'No fue posible guardar las calificaciones.');
      },
    });
  }

  goPanel(): void {
    this.router.navigate(['/admin/evaluations', this.id, 'management-panel']);
  }
}

export function calculateEmployeeTotalStatus(total: number): string | number {
  const value = Number(total) || 0;

  if (value === 0) {
    return '';
  }
  if (value >= 500) {
    return 'EXCELENTE';
  }
  if (value > 400) {
    return 100;
  }
  if (value <= 250) {
    return 'LLAMADO DE ATENCION';
  }
  return 'FALTA';
}
