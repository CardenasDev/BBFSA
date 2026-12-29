import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { SaveSemanaPayload } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones &gt; Semanas</p>
        <h1>{{ editMode() ? 'Editar semana' : 'Nueva semana' }}</h1>
        <p class="muted">Define el año, número de semana y fechas de la proyección.</p>
      </div>
      <a [routerLink]="'/admin/proyecciones/semanas'" class="btn secondary">Volver</a>
    </div>

    <section class="panel">
      @if (formError()) { <div class="alert error">{{ formError() }}</div> }

      <form (ngSubmit)="save()">
        <label>Año
          <input type="number" [(ngModel)]="form.anio" name="anio" required min="2000" max="2100" />
        </label>

        <label>Número de semana
          <input type="number" [(ngModel)]="form.numero_semana" name="numero_semana" required min="1" max="53" />
        </label>

        <label>Nombre de la semana (opcional)
          <input type="text" [(ngModel)]="form.nombre_semana" name="nombre_semana" maxlength="100" />
        </label>

        <label>Fecha de inicio
          <input type="date" [(ngModel)]="form.fecha_inicio" name="fecha_inicio" required />
        </label>

        <label>Fecha de fin
          <input type="date" [(ngModel)]="form.fecha_fin" name="fecha_fin" />
        </label>

        <label>Observaciones
          <textarea [(ngModel)]="form.observaciones" name="observaciones"></textarea>
        </label>

        <div class="modal-actions">
          <button class="btn secondary" type="button" [routerLink]="'/admin/proyecciones/semanas'">Cancelar</button>
          <button class="btn primary" type="submit" [disabled]="loading()">
            {{ editMode() ? 'Actualizar' : 'Crear' }}
          </button>
        </div>
      </form>
    </section>
  `,
})
export class SemanaFormComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly formError = signal('');
  readonly loading = signal(false);
  readonly editMode = signal(false);

  private editingId: number | null = null;

  form: SaveSemanaPayload = {
    anio: new Date().getFullYear(),
    numero_semana: 1,
    fecha_inicio: '',
  };

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.editingId = +id;
      this.editMode.set(true);
      this.cargarSemana(this.editingId);
    }
  }

  cargarSemana(id: number): void {
    this.service.getSemana(id).subscribe({
      next: (s) => {
        this.form = {
          anio: s.anio,
          numero_semana: s.numero_semana,
          nombre_semana: s.nombre_semana ?? '',
          fecha_inicio: s.fecha_inicio,
          fecha_fin: s.fecha_fin ?? '',
          observaciones: s.observaciones ?? '',
        };
      },
      error: () => this.formError.set('No fue posible cargar la semana.'),
    });
  }

  save(): void {
    this.formError.set('');

    if (!this.form.anio || this.form.anio < 2000 || this.form.anio > 2100) {
      this.formError.set('El año debe estar entre 2000 y 2100.');
      return;
    }
    if (!this.form.numero_semana || this.form.numero_semana < 1 || this.form.numero_semana > 53) {
      this.formError.set('El número de semana debe estar entre 1 y 53.');
      return;
    }
    if (!this.form.fecha_inicio) {
      this.formError.set('La fecha de inicio es obligatoria.');
      return;
    }

    this.loading.set(true);

    const payload: SaveSemanaPayload = {
      anio: this.form.anio,
      numero_semana: this.form.numero_semana,
      nombre_semana: this.form.nombre_semana || null,
      fecha_inicio: this.form.fecha_inicio,
      fecha_fin: this.form.fecha_fin || null,
      observaciones: this.form.observaciones || null,
    };

    const finalOp = this.editingId
      ? this.service.createSemana({ ...payload, id_proyeccion_semana: this.editingId })
      : this.service.createSemana(payload);

    finalOp.pipe(finalize(() => this.loading.set(false))).subscribe({
      next: () => this.router.navigate(['/proyecciones/semanas']),
      error: (err) => this.formError.set(apiErrorMessage(err, 'No fue posible guardar la semana.')),
    });
  }
}
