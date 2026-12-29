import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Semana, Bloque } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones &gt; Semanas</p>
        <h1>Semana #{{ semana()?.numero_semana }} · {{ semana()?.anio }}</h1>
        <p class="muted">{{ semana()?.fecha_inicio }} {{ semana()?.fecha_fin ? 'al ' + semana()?.fecha_fin : '' }} ·
          Estado: <strong>{{ semana()?.estado }}</strong></p>
      </div>
      <div class="actions">
        <a [routerLink]="'/proyecciones/semanas'" class="btn secondary">Volver al listado</a>
        @if (auth.hasPermission('PROYECCIONES_CREAR') && semana()?.estado === 'BORRADOR') {
          <button class="btn primary" type="button" (click)="iniciarMuestras()" [disabled]="inicializando()">
            {{ inicializado() ? 'Muestras inicializadas' : 'Inicializar muestras' }}
          </button>
        }
        <a [routerLink]="'/proyecciones/semanas/' + semana()!.id_proyeccion_semana + '/proyeccion'"
           class="btn primary">Ver gráfico de proyección</a>
      </div>
    </div>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    <section class="panel">
      <h2>Captura de muestras por bloque</h2>
      <p class="muted">Registre los 8 valores de muestra por bloque. Cero es un valor válido.</p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Bloque</th>
              <th>Variedad</th>
              <th>Color</th>
              <th>Camas reales</th>
              <th>Espacios de muestra (1-8)</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (bloque of bloques(); track bloque.id_bloque) {
              <tr>
                <td><strong>{{ bloque.nombre }}</strong></td>
                <td>{{ bloque.variedad }}</td>
                <td><span class="chip" [style.background-color]="bloque.color">{{ bloque.color }}</span></td>
                <td>{{ bloque.numero_real_camas }}</td>
                <td>
                  <div class="muestras-grid">
                    @for (espacio of [1,2,3,4,5,6,7,8]; track espacio) {
                      <span class="muestra-cell" [class.filled]="getValor(bloque.id_bloque, espacio) > 0">
                        E{{espacio}}: {{ getValor(bloque.id_bloque, espacio) }}
                      </span>
                    }
                  </div>
                </td>
                <td>
                  <a [routerLink]="'/proyecciones/semanas/' + semana()!.id_proyeccion_semana + '/bloques/' + bloque.id_bloque + '/muestras'"
                     class="btn small">Editar valores</a>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="empty">No hay bloques activos para esta semana.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class SemanaDetalleComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly semana = signal<Semana | null>(null);
  readonly bloques = signal<Bloque[]>([]);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly inicializando = signal(false);
  readonly inicializado = signal(false);

  private semanaId = 0;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.semanaId = +id;
      this.loadSemana();
      this.loadBloques();
    }
  }

  loadSemana(): void {
    this.service.getSemana(this.semanaId).subscribe({
      next: (s) => {
        this.semana.set(s);
        this.inicializado.set(s.estado !== 'BORRADOR');
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cargar la semana.')),
    });
  }

  loadBloques(): void {
    this.service.listBloques(true).subscribe({
      next: (data) => this.bloques.set(data),
      error: () => this.bloques.set([]),
    });
  }

  getValor(idBloque: number, espacio: number): number {
    // Los valores se cargan desde el backend al editar; aquí mostramos 0 por defecto
    // hasta que el usuario los guarde mediante el componente de edición de muestras.
    return 0;
  }

  iniciarMuestras(): void {
    this.inicializando.set(true);
    this.service.iniciarMuestras(this.semanaId).subscribe({
      next: () => {
        this.inicializado.set(true);
        this.loadSemana();
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible inicializar las muestras.')),
      complete: () => this.inicializando.set(false),
    });
  }
}
