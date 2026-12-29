import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { ProyeccionService } from '../../core/services/proyeccion.service';
import { AuthService } from '../../core/services/auth.service';
import { Muestra, SaveMuestraPayload } from '../../core/models/proyeccion.models';
import { apiErrorMessage } from '../../shared/api-error';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Proyecciones &gt; Semanas &gt; Muestras</p>
        <h1>Captura de valores – {{ bloqueNombre }}</h1>
        <p class="muted">Ingrese la cantidad observada en cada uno de los 8 espacios de muestra.</p>
      </div>
      <a [routerLink]="'/admin/proyecciones/semanas/' + idSemana" class="btn secondary">Volver a la semana</a>
    </div>

    <section class="panel">
      @if (error()) { <div class="alert error">{{ error() }}</div> }

      <form (ngSubmit)="guardar()">
        <div class="muestras-grid">
          @for (espacio of espacios; track espacio) {
            <div class="muestra-item">
              <label>Espacio {{ espacio }}</label>
              <input type="number" [(ngModel)]="valores[espacio]" [name]="'v'+espacio"
                     min="0" required />
            </div>
          }
        </div>

        <div class="modal-actions">
          <button class="btn secondary" type="button" [routerLink]="'/admin/proyecciones/semanas/' + idSemana">Cancelar</button>
          <button class="btn primary" type="submit" [disabled]="guardando()">Guardar valores</button>
        </div>
      </form>
    </section>
  `,
})
export class MuestraCapturaComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  idSemana = 0;
  idBloque = 0;
  readonly bloqueNombre = '';

  readonly espacios = [1, 2, 3, 4, 5, 6, 7, 8];
  readonly valores: { [key: number]: number } = {};
  readonly error = signal('');
  readonly guardando = signal(false);

  ngOnInit(): void {
    const semanaId = this.route.snapshot.paramMap.get('idProyeccionSemana');
    const bloqueId = this.route.snapshot.paramMap.get('idBloque');
    if (semanaId && bloqueId) {
      this.idSemana = +semanaId;
      this.idBloque = +bloqueId;
      for (const espacio of this.espacios) {
        this.valores[espacio] = 0;
      }
      this.cargarMuestras();
    }
  }

  cargarMuestras(): void {
    this.service.listMuestras(this.idSemana, this.idBloque).subscribe({
      next: (muestras) => {
        for (const m of muestras) {
          if (m.numero_espacio >= 1 && m.numero_espacio <= 8) {
            this.valores[m.numero_espacio] = m.valor;
          }
        }
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible cargar las muestras.')),
    });
  }

  guardar(): void {
    this.error.set('');
    this.guardando.set(true);

    const guardas = this.espacios.map((espacio) => {
      const payload: SaveMuestraPayload = {
        id_proyeccion_semana: this.idSemana,
        id_bloque: this.idBloque,
        numero_espacio: espacio,
        valor: this.valores[espacio] ?? 0,
      };
      return this.service.saveMuestra(payload);
    });

    forkJoin(guardas).pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: () => {
        this.router.navigate(['/admin/proyecciones/semanas', this.idSemana]);
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible guardar los valores.')),
    });
  }
}
