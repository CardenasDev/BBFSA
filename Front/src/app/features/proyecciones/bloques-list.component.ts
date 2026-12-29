import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Bloque } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

interface BloqueAgrupado {
  id_bloque: number;
  nombre: string;
  activo: boolean;
  variedades: Bloque[];
  totalCamas: number;
}

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones</p>
        <h1>Bloques</h1>
        <p class="muted">Parametriza bloques con una o varias variedades y sus camas reales.</p>
      </div>
      @if (auth.hasPermission('PROYECCIONES_ADMINISTRAR')) {
        <a [routerLink]="'/admin/proyecciones/bloques/nuevo'" class="btn primary">Nuevo bloque</a>
      }
    </div>

    <section class="panel">
      @if (error()) { <div class="alert error">{{ error() }}</div> }

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Bloque</th>
              <th>Variedades asignadas</th>
              <th>Total camas</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (bloque of bloques(); track bloque.id_bloque) {
              <tr>
                <td><strong>{{ bloque.nombre }}</strong></td>
                <td>
                  @for (v of bloque.variedades; track v.id_bloque_variedad) {
                    <div class="variedad-asignada">
                      <span class="chip" [style.background-color]="v.color">{{ v.color }}</span>
                      <span>{{ v.variedad }} — {{ v.numero_real_camas }} camas</span>
                    </div>
                  } @empty {
                    <span class="muted">Sin variedades asignadas</span>
                  }
                </td>
                <td>{{ bloque.totalCamas }}</td>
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
                    <a [routerLink]="'/admin/proyecciones/bloques/' + bloque.id_bloque + '/editar'"
                       class="btn small">Editar</a>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="empty">No hay bloques registrados.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styles: [`
    .variedad-asignada {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
  `],
})
export class BloquesListComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  readonly auth = inject(AuthService);

  readonly bloques = signal<BloqueAgrupado[]>([]);
  readonly error = signal('');
  readonly loading = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.loading.set(true);
    this.service.listBloques(true).subscribe({
      next: (filas) => {
        const mapa = new Map<number, BloqueAgrupado>();
        for (const fila of filas) {
          let agrupado = mapa.get(fila.id_bloque);
          if (!agrupado) {
            agrupado = {
              id_bloque: fila.id_bloque,
              nombre: fila.nombre,
              activo: fila.activo,
              variedades: [],
              totalCamas: 0,
            };
            mapa.set(fila.id_bloque, agrupado);
          }
          if (fila.id_bloque_variedad !== null) {
            agrupado.variedades.push(fila);
            agrupado.totalCamas += fila.numero_real_camas;
          }
        }
        this.bloques.set(Array.from(mapa.values()));
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cargar los bloques.')),
      complete: () => this.loading.set(false),
    });
  }

  toggleEstado(bloque: BloqueAgrupado): void {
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
