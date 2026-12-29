import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { ProyeccionCalculada } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones &gt; Semanas &gt; Proyección</p>
        <h1>Gráfico de proyección – Semana #{{ calculada()?.numero_semana }} · {{ calculada()?.anio }}</h1>
        <p class="muted">Resultado calculado: promedio de 8 muestras × número real de camas por bloque.</p>
      </div>
      <a [routerLink]="'/admin/proyecciones/semanas'" class="btn secondary">Volver a semanas</a>
    </div>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (calculada()) {
      <section class="panel indicators">
        <div class="indicator">
          <div class="value">{{ calculada()!.total_semanal | number }}</div>
          <div class="label">Total semanal (tallos)</div>
        </div>
        <div class="indicator rojo">
          <div class="value">{{ calculada()!.total_rojo | number }}</div>
          <div class="label">Total color rojo</div>
        </div>
        <div class="indicator">
          <div class="value">{{ calculada()!.bloques.length }}</div>
          <div class="label">Bloques incluidos</div>
        </div>
      </section>

      <section class="panel charts">
        <div class="chart-wrap">
          <h3>Participación por color (torta)</h3>
          <div class="torta-placeholder">
            <p class="muted">Gráfico de torta: distribución del total proyectado por color.</p>
            <ul class="leyenda">
              @for (color of colores(); track color) {
                <li>
                  <span class="chip" [style.background-color]="color"></span>
                  {{ color }}: {{ calculada()!.totales_por_color[color] | number }}
                </li>
              }
            </ul>
          </div>
        </div>

        <div class="chart-wrap">
          <h3>Producción por variedad (barras)</h3>
          <div class="barras-placeholder">
            <p class="muted">Gráfico de barras: total proyectado por variedad.</p>
            <ul class="leyenda">
              @for (variedad of variedades(); track variedad) {
                <li>
                  <span class="chip" style="background:#4a90e2"></span>
                  {{ variedad }}: {{ calculada()!.totales_por_variedad[variedad] | number }}
                </li>
              }
            </ul>
          </div>
        </div>
      </section>

      <section class="panel">
        <h2>Detalle por bloque</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bloque</th>
                <th>Variedad</th>
                <th>Color</th>
                <th>Camas</th>
                <th>Promedio muestra</th>
                <th>Proyección bloque</th>
              </tr>
            </thead>
            <tbody>
              @for (b of calculada()!.bloques; track b.id_bloque) {
                <tr>
                  <td><strong>{{ b.nombre_bloque }}</strong></td>
                  <td>{{ b.variedad }}</td>
                  <td><span class="chip" [style.background-color]="b.color">{{ b.color }}</span></td>
                  <td>{{ b.numero_real_camas }}</td>
                  <td>{{ b.promedio_muestra | number:'1.2-4' }}</td>
                  <td><strong>{{ b.proyeccion_bloque | number }}</strong></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
})
export class ProyeccionGraficoComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly calculada = signal<ProyeccionCalculada | null>(null);
  readonly error = signal('');
  readonly loading = signal(false);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.load(+id);
    }
  }

  load(id: number): void {
    this.loading.set(true);
    this.service.getProyeccionCalculada(id).subscribe({
      next: (data) => this.calculada.set(data),
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible calcular la proyección.')),
      complete: () => this.loading.set(false),
    });
  }

  colores(): string[] {
    const c = this.calculada();
    if (!c) return [];
    return Object.keys(c.totales_por_color);
  }

  variedades(): string[] {
    const v = this.calculada();
    if (!v) return [];
    return Object.keys(v.totales_por_variedad);
  }
}
