import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, finalize, forkJoin } from 'rxjs';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import {
  Bloque,
  Variedad,
  BloqueVariedad,
  SaveBloquePayload,
  SaveBloqueVariedadPayload,
} from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

interface FilaVariedad {
  id_bloque_variedad: number | null;
  id_variedad: number;
  numero_real_camas: number;
}

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones &gt; Bloques</p>
        <h1>{{ editMode() ? 'Editar bloque' : 'Nuevo bloque' }}</h1>
        <p class="muted">Defina el bloque y añada las variedades con su número real de camas.</p>
      </div>
      <a [routerLink]="'/admin/proyecciones/bloques'" class="btn secondary">Volver</a>
    </div>

    <section class="panel">
      @if (formError()) { <div class="alert error">{{ formError() }}</div> }

      <form (ngSubmit)="save()">
        <label>Nombre del bloque
          <input type="text" [(ngModel)]="nombre" name="nombre" required maxlength="150" />
        </label>

        <h2>Variedades del bloque</h2>
        <p class="muted">Seleccione una o varias variedades y asigne las camas reales de cada una.</p>

        <table>
          <thead>
            <tr>
              <th>Variedad</th>
              <th>Color</th>
              <th>Número real de camas</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            @for (fila of filas; track $index) {
              <tr>
                <td>
                  <select [(ngModel)]="fila.id_variedad" [name]="'id_variedad_' + $index" required>
                    <option value="">-- Seleccione --</option>
                    @for (v of variedadesDisponibles(); track v.id_variedad) {
                      <option [value]="v.id_variedad">{{ v.nombre }}</option>
                    }
                  </select>
                </td>
                <td>
                  <span class="chip" [style.background-color]="colorDeVariedad(fila.id_variedad)">
                    {{ colorDeVariedad(fila.id_variedad) }}
                  </span>
                </td>
                <td>
                  <input
                    type="number"
                    [(ngModel)]="fila.numero_real_camas"
                    [name]="'camas_' + $index"
                    required
                    min="0"
                  />
                </td>
                <td>
                  <button class="btn small secondary" type="button" (click)="quitarFila($index)">Quitar</button>
                </td>
              </tr>
            }
          </tbody>
        </table>

        <button class="btn secondary" type="button" (click)="agregarFila()">+ Añadir variedad</button>

        <div class="modal-actions">
          <button class="btn secondary" type="button" [routerLink]="'/admin/proyecciones/bloques'">Cancelar</button>
          <button class="btn primary" type="submit" [disabled]="loading()">
            {{ editMode() ? 'Actualizar' : 'Crear' }}
          </button>
        </div>
      </form>
    </section>
  `,
})
export class BloqueFormComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly variedades = signal<Variedad[]>([]);
  readonly formError = signal('');
  readonly loading = signal(false);
  readonly editMode = signal(false);

  private editingId: number | null = null;
  private asignacionesOriginales: BloqueVariedad[] = [];

  nombre = '';
  filas: FilaVariedad[] = [{ id_bloque_variedad: null, id_variedad: 0, numero_real_camas: 0 }];

  ngOnInit(): void {
    this.service.listVariedades(true).subscribe({
      next: (v) => this.variedades.set(v),
      error: () => this.variedades.set([]),
    });

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.editingId = +id;
      this.editMode.set(true);
      this.cargarBloque(this.editingId);
    }
  }

  cargarBloque(id: number): void {
    this.service.listBloques(true).subscribe({
      next: (bloques) => {
        const bloque = bloques.find((b) => b.id_bloque === id);
        if (bloque) {
          this.nombre = bloque.nombre;
        }
      },
      error: () => this.formError.set('No fue posible cargar el bloque.'),
    });

    this.service.listBloqueVariedades(id).subscribe({
      next: (asignaciones) => {
        this.asignacionesOriginales = asignaciones;
        this.filas = asignaciones.map((a) => ({
          id_bloque_variedad: a.id_bloque_variedad,
          id_variedad: a.id_variedad,
          numero_real_camas: a.numero_real_camas,
        }));
        if (this.filas.length === 0) {
          this.agregarFila();
        }
      },
      error: () => this.formError.set('No fue posible cargar las variedades del bloque.'),
    });
  }

  variedadesDisponibles(): Variedad[] {
    return this.variedades().filter((v) => v.activo);
  }

  colorDeVariedad(idVariedad: number): string {
    return this.variedades().find((v) => v.id_variedad === idVariedad)?.color ?? '-';
  }

  agregarFila(): void {
    this.filas.push({ id_bloque_variedad: null, id_variedad: 0, numero_real_camas: 0 });
  }

  quitarFila(index: number): void {
    this.filas.splice(index, 1);
    if (this.filas.length === 0) {
      this.agregarFila();
    }
  }

  save(): void {
    this.formError.set('');
    const nombre = this.nombre?.trim();
    if (!nombre) {
      this.formError.set('El nombre del bloque es obligatorio.');
      return;
    }

    if (this.filas.length === 0) {
      this.formError.set('Debe añadir al menos una variedad.');
      return;
    }

    for (const fila of this.filas) {
      if (!fila.id_variedad || fila.id_variedad <= 0) {
        this.formError.set('Debe seleccionar una variedad en cada fila.');
        return;
      }
      if (fila.numero_real_camas == null || fila.numero_real_camas < 0) {
        this.formError.set('El número real de camas debe ser mayor o igual a 0.');
        return;
      }
    }

    this.loading.set(true);

    const payloadInicial: SaveBloquePayload = {
      nombre,
      id_variedad: this.filas[0].id_variedad,
      numero_real_camas: this.filas[0].numero_real_camas,
      activo: true,
    };

    const operacionBloque: Observable<Bloque> = this.editingId
      ? this.service.updateBloque(this.editingId, { ...payloadInicial, id_bloque: this.editingId })
      : this.service.createBloque(payloadInicial);

    operacionBloque.pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (bloqueGuardado: Bloque) => {
        const idBloque = bloqueGuardado.id_bloque ?? this.editingId ?? 0;
        this.sincronizarVariedades(idBloque);
      },
      error: (err: unknown) =>
        this.formError.set(apiErrorMessage(err, 'No fue posible guardar el bloque.')),
    });
  }

  private sincronizarVariedades(idBloque: number): void {
    const conservadas = new Set(
      this.filas
        .filter((f) => f.id_bloque_variedad !== null)
        .map((f) => f.id_bloque_variedad as number),
    );

    const eliminaciones = this.asignacionesOriginales
      .filter((a) => !conservadas.has(a.id_bloque_variedad))
      .map((a) => this.service.deleteBloqueVariedad(idBloque, a.id_bloque_variedad));

    const actualizaciones = this.filas
      .filter((f) => f.id_bloque_variedad !== null)
      .map((f) => {
        const payload: SaveBloqueVariedadPayload = {
          id_variedad: f.id_variedad,
          numero_real_camas: f.numero_real_camas,
          activo: true,
        };
        return this.service.updateBloqueVariedad(
          idBloque,
          f.id_bloque_variedad as number,
          payload,
        );
      });

    const primerasNuevas = this.editingId ? this.filas : this.filas.slice(1);
    const creaciones = primerasNuevas
      .filter((f) => f.id_bloque_variedad === null)
      .map((f) => {
        const payload: SaveBloqueVariedadPayload = {
          id_variedad: f.id_variedad,
          numero_real_camas: f.numero_real_camas,
          activo: true,
        };
        return this.service.createBloqueVariedad(idBloque, payload);
      });

    const operaciones: Observable<unknown>[] = [
      ...eliminaciones,
      ...actualizaciones,
      ...creaciones,
    ];

    if (operaciones.length === 0) {
      this.loading.set(false);
      this.router.navigate(['/admin/proyecciones/bloques']);
      return;
    }

    forkJoin(operaciones).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/admin/proyecciones/bloques']);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.formError.set(apiErrorMessage(err, 'No fue posible guardar las variedades del bloque.'));
      },
    });
  }
}
