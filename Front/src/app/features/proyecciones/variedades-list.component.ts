import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Variedad } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones</p>
        <h1>Variedades</h1>
        <p class="muted">Catálogo de variedades de rosa con su color asociado.</p>
      </div>
      @if (auth.hasPermission('PROYECCIONES_ADMINISTRAR')) {
        <a [routerLink]="'/admin/proyecciones/variedades/nuevo'" class="btn primary">Nueva variedad</a>
      }
    </div>

    <section class="panel">
      @if (error()) { <div class="alert error">{{ error() }}</div> }

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Color</th>
              <th>Código hex</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (v of variedades(); track v.id_variedad) {
              <tr>
                <td><strong>{{ v.nombre }}</strong></td>
                <td><span class="chip" [style.background-color]="v.color">{{ v.color }}</span></td>
                <td>{{ v.codigo_hex || '-' }}</td>
                <td>
                  <span class="badge" [class.success]="v.activo">
                    {{ v.activo ? 'ACTIVO' : 'INACTIVO' }}
                  </span>
                </td>
                <td>
                  @if (auth.hasPermission('PROYECCIONES_ADMINISTRAR')) {
                    <button class="btn small secondary" type="button" (click)="toggleEstado(v)"
                            [disabled]="loading()">
                      {{ v.activo ? 'Inactivar' : 'Activar' }}
                    </button>
                    <a [routerLink]="'/admin/proyecciones/variedades/' + v.id_variedad + '/editar'"
                       class="btn small">Editar</a>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="empty">No hay variedades registradas.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class VariedadesListComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  readonly auth = inject(AuthService);

  readonly variedades = signal<Variedad[]>([]);
  readonly error = signal('');
  readonly loading = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.loading.set(true);
    this.service.listVariedades(true).subscribe({
      next: (data) => this.variedades.set(data),
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cargar las variedades.')),
      complete: () => this.loading.set(false),
    });
  }

  toggleEstado(variedad: Variedad): void {
    const next = !variedad.activo;
    if (variedad.activo && !confirm(`¿Desea inactivar la variedad ${variedad.nombre}?`)) return;

    this.loading.set(true);
    this.service.toggleVariedadEstado(variedad.id_variedad, next).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cambiar el estado de la variedad.')),
      complete: () => this.loading.set(false),
    });
  }
}
