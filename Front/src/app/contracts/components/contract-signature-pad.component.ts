import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  input,
  output,
  signal,
} from '@angular/core';

@Component({
  selector: 'app-contract-signature-pad',
  standalone: true,
  template: `
    <div class="signature-backdrop" (click)="backdropClick($event)">
      <section
        #dialog
        class="signature-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="signature-title"
        aria-describedby="signature-help"
        tabindex="-1"
      >
        <h2 id="signature-title">Firma digital del trabajador</h2>
        <p id="signature-help" class="signature-help">
          Dibuja la firma con el mouse o el puntero. Es una representación gráfica, no una firma electrónica.
        </p>

        @if (canvasError()) {
          <div class="alert error" role="alert">{{ canvasError() }}</div>
        }
        @if (error()) {
          <div class="alert error" role="alert">{{ error() }}</div>
        }
        @if (emptyWarning()) {
          <p class="signature-warning" role="alert" aria-live="assertive">{{ emptyWarning() }}</p>
        }

        <canvas
          #pad
          class="signature-canvas"
          width="640"
          height="240"
          aria-label="Lienzo para dibujar la firma del trabajador"
          (pointerdown)="onPointerDown($event)"
          (pointermove)="onPointerMove($event)"
          (pointerup)="onPointerUp($event)"
          (pointercancel)="onPointerUp($event)"
        ></canvas>

        <div class="signature-actions">
          <button class="btn primary" type="button" (click)="accept()" [disabled]="saving() || !!canvasError()">
            {{ saving() ? 'Guardando...' : 'Aceptar' }}
          </button>
          <button class="btn secondary" type="button" (click)="clear()" [disabled]="saving()">Limpiar</button>
          <button class="btn ghost" type="button" (click)="cancel()" [disabled]="saving()">Cancelar</button>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .signature-backdrop{position:fixed;inset:0;z-index:3000;display:grid;place-items:center;padding:1rem;background:rgba(10,30,24,.55)}
    .signature-dialog{width:min(700px,100%);max-height:calc(100vh - 2rem);overflow:auto;padding:1.25rem;border-radius:16px;background:#fff;box-shadow:0 24px 80px rgba(0,0,0,.35)}
    .signature-dialog h2{margin:0 0 .4rem;font-size:1.2rem}
    .signature-help{margin:0 0 .9rem;color:#5b675f;font-size:.85rem;line-height:1.45}
    .signature-warning{margin:.6rem 0 0;color:#b42318;font-weight:600;font-size:.85rem}
    .signature-canvas{display:block;width:100%;height:240px;border:1px dashed #9aa7a0;border-radius:10px;background:#fff;touch-action:none;cursor:crosshair}
    .signature-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.5rem;margin-top:1rem}
  `],
})
export class ContractSignaturePadComponent implements AfterViewInit {
  readonly saving = input(false);
  readonly error = input('');

  readonly accepted = output<string>();
  readonly cancelled = output<void>();

  @ViewChild('pad') private pad?: ElementRef<HTMLCanvasElement>;
  @ViewChild('dialog') private dialog?: ElementRef<HTMLElement>;

  readonly canvasError = signal('');
  readonly emptyWarning = signal('');

  private ctx: CanvasRenderingContext2D | null = null;
  private drawing = false;
  private hasStrokes = false;

  ngAfterViewInit(): void {
    const canvas = this.pad?.nativeElement;
    if (!canvas) return;

    this.ctx = canvas.getContext('2d');
    if (!this.ctx) {
      this.canvasError.set('No fue posible preparar el lienzo de firma.');
      return;
    }

    this.resetCanvas();
    queueMicrotask(() => this.dialog?.nativeElement.focus());
  }

  onPointerDown(event: PointerEvent): void {
    if (this.saving() || !this.ctx) return;

    this.emptyWarning.set('');
    const { x, y } = this.point(event);
    this.ctx.beginPath();
    this.ctx.moveTo(x, y);
    this.ctx.lineTo(x + 0.01, y + 0.01);
    this.ctx.stroke();

    this.drawing = true;
    this.hasStrokes = true;
    this.pad?.nativeElement.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.drawing || this.saving() || !this.ctx) return;

    const { x, y } = this.point(event);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
    event.preventDefault();
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.drawing) return;
    this.drawing = false;
    const canvas = this.pad?.nativeElement;
    if (canvas?.hasPointerCapture?.(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  }

  accept(): void {
    if (this.saving()) return;

    let dataUrl = '';
    try {
      dataUrl = this.pad?.nativeElement.toDataURL('image/png') ?? '';
    } catch {
      this.canvasError.set('No fue posible obtener la imagen de la firma.');
      return;
    }
    if (!this.hasStrokes || !dataUrl.startsWith('data:image/png;base64,')) {
      this.emptyWarning.set('Dibuja tu firma antes de continuar.');
      return;
    }

    this.emptyWarning.set('');
    this.accepted.emit(dataUrl);
  }

  clear(): void {
    this.emptyWarning.set('');
    this.drawing = false;
    this.hasStrokes = false;
    this.resetCanvas();
    this.pad?.nativeElement.focus();
  }

  cancel(): void {
    this.cancelled.emit();
  }

  backdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.cancel();
  }

  @HostListener('document:keydown.escape')
  escape(): void {
    this.cancel();
  }

  private resetCanvas(): void {
    const canvas = this.pad?.nativeElement;
    if (!canvas || !this.ctx) return;

    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.ctx.strokeStyle = '#111827';
    this.ctx.lineWidth = 2.6;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  private point(event: PointerEvent): { x: number; y: number } {
    const canvas = this.pad!.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || 1);
    const scaleY = canvas.height / (rect.height || 1);

    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }
}
