import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Semana } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones</p>
        <h1>Semanas de proyección</h1>
        <p class="muted">Lista de semanas creadas para capturar y consultar proyecciones de producción.</p>
      </div>
      @if (auth.hasPermission('PROYECCIONES_CREAR')) {
        <a [routerLink]="'/admin/proyecciones/semanas/nuevo'" class="btn primary">Nueva semana</a>
      }
    </div>

    <section class="panel">
      @if (error()) { <div class="alert error">{{ error() }}</div> }

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Año</th>
              <th>Número de semana</th>
              <th>Fechas</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (s of semanas(); track s.id_proyeccion_semana) {
              <tr>
                <td>{{ s.anio }}</td>
                <td>{{ s.numero_semana }}</td>
                <td>{{ s.fecha_inicio }} {{ s.fecha_fin ? 'al ' + s.fecha_fin : '' }}</td>
                <td>
                  <span class="badge" [class.success]="s.estado === 'COMPLETADA'">
                    {{ s.estado }}
                  </span>
                </td>
                <td>
                  <a [routerLink]="'/admin/proyecciones/semanas/' + s.id_proyeccion_semana" class="btn small">Ver</a>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="empty">No hay semanas de proyección registradas.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class SemanasListComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  readonly auth = inject(AuthService);

  readonly semanas = signal<Semana[]>([]);
  readonly error = signal('');
  readonly loading = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.loading.set(true);
    this.service.listSemanas().subscribe({
      next: (data) => this.semanas.set(data),
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cargar las semanas.')),
      complete: () => this.loading.set(false),
    });
  }
}
