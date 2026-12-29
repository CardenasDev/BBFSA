import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Variedad, SaveVariedadPayload } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';

const COLORES_PREDEFINIDOS = [
  '#FF0000', '#FF6347', '#FF7F50', '#FFB6C1', '#FFC0CB', '#FF69B4',
  '#FF1493', '#DB7093', '#C71585', '#8B008B', '#4B0082', '#8A2BE2',
  '#7FFF00', '#00FF00', '#32CD32', '#228B22', '#006400', '#00CED1',
  '#00BFFF', '#1E90FF', '#0000FF', '#00008B', '#4169E1', '#6495ED',
  '#FFFACD', '#F0E68C', '#B8860B', '#DAA520', '#D2691E', '#8B4513',
  '#A52A2A', '#800000', '#000000', '#FFFFFF', '#808080', '#A9A9A9',
];

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones &gt; Variedades</p>
        <h1>{{ editMode() ? 'Editar variedad' : 'Nueva variedad' }}</h1>
        <p class="muted">Define una variedad de rosa con su color asociado.</p>
      </div>
      <a [routerLink]="'/admin/proyecciones/variedades'" class="btn secondary">Volver</a>
    </div>

    <section class="panel">
      @if (formError()) { <div class="alert error">{{ formError() }}</div> }

      <form (ngSubmit)="save()">
        <label>Nombre de la variedad
          <input type="text" [(ngModel)]="form.nombre" name="nombre" required maxlength="150" />
        </label>

        <label>Color
          <div class="color-selector">
            <div class="color-palette">
              @for (c of coloresPredefinidos; track c) {
                <button
                  type="button"
                  class="color-chip"
                  [class.active]="form.color === c"
                  [style.background-color]="c"
                  (click)="seleccionarColor(c)"
                  [attr.title]="c"
                ></button>
              }
            </div>
            <label class="color-hex-label">
              Valor hex:
              <input type="color" [(ngModel)]="form.color" name="color" />
            </label>
          </div>
        </label>

        <label>Código hex (opcional)
          <input type="text" [(ngModel)]="form.codigo_hex" name="codigo_hex"
                 maxlength="7" placeholder="#RRGGBB" />
        </label>

        <div class="modal-actions">
          <button class="btn secondary" type="button" [routerLink]="'/admin/proyecciones/variedades'">Cancelar</button>
          <button class="btn primary" type="submit" [disabled]="loading()">
            {{ editMode() ? 'Actualizar' : 'Crear' }}
          </button>
        </div>
      </form>
    </section>
  `,
  styles: [`
    .color-palette {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 10px;
    }
    .color-chip {
      width: 30px;
      height: 30px;
      border: 2px solid transparent;
      border-radius: 50%;
      cursor: pointer;
      padding: 0;
      background-clip: padding-box;
    }
    .color-chip.active {
      border-color: #000;
      transform: scale(1.1);
    }
    .color-hex-label {
      display: block;
      margin-top: 8px;
      font-size: 0.85rem;
      color: #555;
    }
    .color-hex-label input[type="color"] {
      width: 40px;
      height: 30px;
      border: none;
      cursor: pointer;
      vertical-align: middle;
      margin-left: 6px;
    }
  `],
})
export class VariedadFormComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly coloresPredefinidos = COLORES_PREDEFINIDOS;
  readonly formError = signal('');
  readonly loading = signal(false);
  readonly editMode = signal(false);

  private editingId: number | null = null;

  form: SaveVariedadPayload = { nombre: '', color: '#FF0000', activo: true };

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.editingId = +id;
      this.editMode.set(true);
      this.cargarVariedad(this.editingId);
    }
  }

  cargarVariedad(id: number): void {
    this.service.listVariedades(true).subscribe({
      next: (vs) => {
        const v = vs.find((x) => x.id_variedad === id);
        if (v) {
          this.form = {
            nombre: v.nombre,
            color: v.color || '#FF0000',
            codigo_hex: v.codigo_hex,
            activo: v.activo,
          };
        }
      },
      error: () => this.formError.set('No fue posible cargar la variedad.'),
    });
  }

  seleccionarColor(codigo: string): void {
    this.form.color = codigo;
  }

  save(): void {
    this.formError.set('');
    const nombre = this.form.nombre?.trim();
    if (!nombre) {
      this.formError.set('El nombre de la variedad es obligatorio.');
      return;
    }
    if (!this.form.color) {
      this.formError.set('El color de la variedad es obligatorio.');
      return;
    }

    this.loading.set(true);

    const payload: SaveVariedadPayload = {
      nombre,
      color: this.form.color,
      codigo_hex: this.form.codigo_hex || null,
      activo: true,
    };

    const op = this.editingId
      ? this.service.updateVariedad(this.editingId, { ...payload, id_variedad: this.editingId })
      : this.service.createVariedad(payload);

    op.pipe(finalize(() => this.loading.set(false))).subscribe({
      next: () => this.router.navigate(['/admin/proyecciones/variedades']),
      error: (err) => this.formError.set(apiErrorMessage(err, 'No fue posible guardar la variedad.')),
    });
  }
}
