import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';
import { ParametersService } from '../../core/services/parameters.service';
import { CleanupFile, CleanupFilters } from '../../core/models/api.models';
import { apiErrorMessage } from '../../shared/api-error';
import { blobErrorMessage } from '../../shared/file-download';
import { FeedbackDialogComponent } from '../../shared/feedback-dialog.component';

type CleanupDialog =
  | { kind: 'confirm'; message: string }
  | { kind: 'result'; type: 'success' | 'error'; message: string };

@Component({
  standalone: true,
  imports: [FormsModule, FeedbackDialogComponent],
  template: `
    <div class="page-heading">
      <div>
        <p class="eyebrow">Parámetros</p>
        <h1>Limpieza de archivos</h1>
        <p class="muted">Lista los archivos del storage por fecha y elimina los que ya no se necesitan.</p>
      </div>
      @if (auth.hasPermission('ARCHIVOS_LIMPIEZA_ELIMINAR')) {
        <button class="btn danger-outline" type="button" [disabled]="loading() || selected().size === 0" (click)="requestDelete()">
          Eliminar seleccionados ({{ selected().size }})
        </button>
      }
    </div>

    <section class="panel">
      @if (error()) { <div class="alert error">{{ error() }}</div> }

      <form class="filters" (ngSubmit)="load()">
        <label>Desde
          <input type="date" name="date_from" [(ngModel)]="filters.date_from" />
        </label>
        <label>Hasta
          <input type="date" name="date_to" [(ngModel)]="filters.date_to" />
        </label>
        <label>Origen
          <select name="origen" [(ngModel)]="filters.origen">
            <option value="">Todos</option>
            <option value="PUBLICO">Público</option>
            <option value="PRIVADO">Privado</option>
          </select>
        </label>
        <button class="btn primary" type="submit" [disabled]="loading()">Filtrar</button>
        <button class="btn secondary" type="button" [disabled]="loading()" (click)="clear()">Limpiar</button>
      </form>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th></th>
              <th>Archivo</th>
              <th>Origen</th>
              <th>Fecha (disco)</th>
              <th>Tamaño</th>
              <th>Referencias</th>
              <th>Vista previa</th>
            </tr>
          </thead>
          <tbody>
            @for (file of files(); track file.ruta) {
              <tr>
                <td>
                  @if (auth.hasPermission('ARCHIVOS_LIMPIEZA_ELIMINAR')) {
                    <input type="checkbox" [attr.aria-label]="'Seleccionar ' + file.nombre" [checked]="isSelected(file.ruta)" (change)="toggle(file.ruta, $event)" />
                  }
                </td>
                <td><strong>{{ file.nombre }}</strong></td>
                <td><span class="badge" [class.success]="file.origen === 'PUBLICO'">{{ file.origen }}</span></td>
                <td>{{ file.fecha_mtime }}</td>
                <td>{{ formatSize(file.peso_bytes) }}</td>
                <td>
                  @if (file.referenciado) {
                    <span class="badge warning" [title]="file.tablas_referencia.join(', ')">Referenciado ({{ file.tablas_referencia.length }})</span>
                  } @else {
                    <span class="badge">Huérfano</span>
                  }
                </td>
                <td>
                  <button class="btn small secondary" type="button" [disabled]="previewing() === file.ruta" (click)="openPreview(file)">
                    {{ previewing() === file.ruta ? 'Abriendo…' : 'Ver archivo' }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="empty">No hay archivos para los filtros seleccionados.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    @if (dialog(); as current) {
      <app-feedback-dialog
        [type]="current.kind === 'confirm' ? 'warning' : current.type"
        [title]="current.kind === 'confirm' ? 'Confirmar eliminación' : (current.type === 'success' ? 'Eliminación completada' : 'Eliminación con incidencias')"
        [message]="current.message"
        [actionLabel]="current.kind === 'confirm' ? 'Eliminar definitivamente' : ''"
        [closeLabel]="current.kind === 'confirm' ? 'Cancelar' : 'Entendido'"
        (action)="confirmDelete()"
        (closed)="dialog.set(null)"
      />
    }
  `,
})
export class ParametersLimpiezaComponent implements OnInit {
  private readonly service = inject(ParametersService);
  readonly auth = inject(AuthService);

  readonly files = signal<CleanupFile[]>([]);
  readonly selected = signal<Set<string>>(new Set());
  readonly error = signal('');
  readonly loading = signal(false);
  readonly previewing = signal<string | null>(null);
  readonly dialog = signal<CleanupDialog | null>(null);

  filters: CleanupFilters = { date_from: '', date_to: '', origen: '' };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.loading.set(true);
    this.service
      .listCleanupFiles(this.filters)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (files) => {
          this.files.set(files);
          const valid = new Set(files.map((file) => file.ruta));
          this.selected.set(new Set([...this.selected()].filter((ruta) => valid.has(ruta))));
        },
        error: (err) => this.error.set(apiErrorMessage(err, 'No fue posible listar los archivos.')),
      });
  }

  clear(): void {
    this.filters = { date_from: '', date_to: '', origen: '' };
    this.load();
  }

  isSelected(ruta: string): boolean {
    return this.selected().has(ruta);
  }

  toggle(ruta: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = new Set(this.selected());
    if (checked) {
      next.add(ruta);
    } else {
      next.delete(ruta);
    }
    this.selected.set(next);
  }

  openPreview(file: CleanupFile): void {
    if (file.origen === 'PUBLICO') {
      window.open(file.preview_url, '_blank', 'noopener,noreferrer');
      return;
    }

    this.previewing.set(file.ruta);
    this.service
      .previewCleanupFile(file.ruta)
      .pipe(finalize(() => this.previewing.set(null)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank', 'noopener,noreferrer');
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: (err) => this.dialog.set({
          kind: 'result',
          type: 'error',
          message: `No fue posible abrir ${file.nombre}.\n${blobErrorMessage(err, 'Intente nuevamente.')}`,
        }),
      });
  }

  requestDelete(): void {
    const rutas = [...this.selected()];
    if (rutas.length === 0) {
      return;
    }

    const referenciados = this.files().filter((file) => this.selected().has(file.ruta) && file.referenciado);
    const warning = referenciados.length > 0
      ? `\n\n${referenciados.length} de los archivos seleccionados están referenciados en la BD. Las URLs quedarán rotas.`
      : '';

    this.dialog.set({
      kind: 'confirm',
      message: `Va a eliminar permanentemente ${rutas.length} archivo(s):\n${rutas.map((ruta) => this.files().find((file) => file.ruta === ruta)?.nombre ?? ruta).join(', ')}.${warning}`,
    });
  }

  confirmDelete(): void {
    const rutas = [...this.selected()];
    this.loading.set(true);
    this.service
      .deleteCleanupFiles(rutas)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (result) => {
          this.selected.set(new Set());
          this.load();
          const message = result.fallidos.length > 0
            ? `Eliminados: ${result.eliminados}. Con incidencias: ${result.fallidos.map((f) => `${f.ruta} (${f.motivo})`).join('; ')}.`
            : `Eliminados: ${result.eliminados} archivo(s).`;
          this.dialog.set({ kind: 'result', type: result.fallidos.length > 0 ? 'error' : 'success', message });
        },
        error: (err) => this.dialog.set({
          kind: 'result',
          type: 'error',
          message: `No fue posible eliminar los archivos.\n${apiErrorMessage(err, 'Intente nuevamente.')}`,
        }),
      });
  }

  formatSize(bytes: number): string {
    if (!bytes) { return '0 B'; }
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
  }
}
