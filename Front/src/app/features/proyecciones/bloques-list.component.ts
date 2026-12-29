import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Bloque } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones</p>
        <h1>Bloques</h1>
        <p class="muted">Parametriza los bloques de producción con su variedad y número real de camas.</p>
      </div>
      @if (auth.hasPermission('PROYECCIONES_ADMINISTRAR')) {
        <a [routerLink]="'/proyecciones/bloques/nuevo'" class="btn primary">Nuevo bloque</a>
      }
    </div>

    <section class="panel">
      @if (error()) { <div class="alert error">{{ error() }}</div> }

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Variedad</th>
              <th>Color</th>
              <th>Camas reales</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (bloque of bloques(); track bloque.id_bloque) {
              <tr>
                <td><strong>{{ bloque.nombre }}</strong></td>
                <td>{{ bloque.variedad }}</td>
                <td>
                  <span class="chip" [style.background-color]="bloque.color">{{ bloque.color }}</span>
                </td>
                <td>{{ bloque.numero_real_camas }}</td>
                <td>
                  <span class="badge" [class.success]="bloque.activo">
                    {{ bloque.activo ? 'ACTIVO' : 'INACTIVO' }}
                  </span>
                </td>
                <td>
                  @if (auth.hasPermission('PROYECCIONES_ADMINISTRAR')) {
                    <button class="btn small secondary" type="button" (click)="toggleEstado(bloque)"
                            [disabled]="loading()">
                      {{ bloque.activo ? 'Inactivar' : 'Activar' }}
                    </button>
                    <a [routerLink]="'/proyecciones/bloques/' + bloque.id_bloque + '/editar'"
                       class="btn small">Editar</a>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="empty">No hay bloques registrados.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class BloquesListComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  readonly auth = inject(AuthService);

  readonly bloques = signal<Bloque[]>([]);
  readonly error = signal('');
  readonly loading = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.loading.set(true);
    this.service.listBloques(true).subscribe({
      next: (data) => this.bloques.set(data),
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cargar los bloques.')),
      complete: () => this.loading.set(false),
    });
  }

  toggleEstado(bloque: Bloque): void {
    const next = !bloque.activo;
    if (bloque.activo && !confirm(`¿Desea inactivar el bloque ${bloque.nombre}?`)) return;

    this.loading.set(true);
    this.service.toggleBloqueEstado(bloque.id_bloque, next).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cambiar el estado del bloque.')),
      complete: () => this.loading.set(false),
    });
  }
}
