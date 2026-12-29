import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Variedad } from '../../core/models/proyeccion.models';
import { SaveBloquePayload } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones &gt; Bloques</p>
        <h1>{{ editMode() ? 'Editar bloque' : 'Nuevo bloque' }}</h1>
        <p class="muted">Define un bloque con su variedad asociada y el número real de camas.</p>
      </div>
      <a [routerLink]="'/proyecciones/bloques'" class="btn secondary">Volver</a>
    </div>

    <section class="panel">
      @if (formError()) { <div class="alert error">{{ formError() }}</div> }

      <form (ngSubmit)="save()">
        <label>Nombre del bloque
          <input type="text" [(ngModel)]="form.nombre" name="nombre" required maxlength="150" />
        </label>

        <label>Variedad
          <select [(ngModel)]="form.id_variedad" name="id_variedad" required>
            <option value="">-- Seleccione una variedad --</option>
            @for (v of variedades(); track v.id_variedad) {
              <option [value]="v.id_variedad">{{ v.nombre }} ({{ v.color }})</option>
            }
          </select>
        </label>

        <label>Número real de camas
          <input type="number" [(ngModel)]="form.numero_real_camas" name="numero_real_camas"
                 required min="0" />
        </label>

        <div class="modal-actions">
          <button class="btn secondary" type="button" [routerLink]="'/proyecciones/bloques'">Cancelar</button>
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

  form: SaveBloquePayload = { nombre: '', id_variedad: 0, numero_real_camas: 0 };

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
        const b = bloques.find((x) => x.id_bloque === id);
        if (b) {
          this.form = {
            nombre: b.nombre,
            id_variedad: b.id_variedad,
            numero_real_camas: b.numero_real_camas,
          };
        }
      },
      error: () => this.formError.set('No fue posible cargar el bloque.'),
    });
  }

  save(): void {
    this.formError.set('');
    const nombre = this.form.nombre?.trim();
    if (!nombre) {
      this.formError.set('El nombre del bloque es obligatorio.');
      return;
    }
    if (!this.form.id_variedad || this.form.id_variedad <= 0) {
      this.formError.set('Debe seleccionar una variedad.');
      return;
    }
    if (this.form.numero_real_camas == null || this.form.numero_real_camas < 0) {
      this.formError.set('El número real de camas debe ser mayor o igual a 0.');
      return;
    }

    this.loading.set(true);

    const payload: SaveBloquePayload = {
      nombre,
      id_variedad: this.form.id_variedad,
      numero_real_camas: this.form.numero_real_camas,
    };

    const op = this.editingId
      ? this.service.updateBloque(this.editingId, { ...payload, id_bloque: this.editingId })
      : this.service.createBloque(payload);

    op.pipe(finalize(() => this.loading.set(false))).subscribe({
      next: () => this.router.navigate(['/proyecciones/bloques']),
      error: (err) => this.formError.set(apiErrorMessage(err, 'No fue posible guardar el bloque.')),
    });
  }
}
