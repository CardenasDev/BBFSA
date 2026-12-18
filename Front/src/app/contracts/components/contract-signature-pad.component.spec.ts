import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ContractSignaturePadComponent } from './contract-signature-pad.component';

describe('ContractSignaturePadComponent', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => ({
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
      }) as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AAAA');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function createPad() {
    await TestBed.configureTestingModule({
      imports: [ContractSignaturePadComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(ContractSignaturePadComponent);
    fixture.detectChanges();
    return fixture;
  }

  function canvasOf(fixture: ComponentFixture<ContractSignaturePadComponent>): HTMLCanvasElement {
    return (fixture.nativeElement as HTMLElement).querySelector('canvas') as HTMLCanvasElement;
  }

  function buttonOf(fixture: ComponentFixture<ContractSignaturePadComponent>, text: string): HTMLButtonElement {
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    const button = buttons.find((item) => item.textContent?.trim() === text);
    if (!button) throw new Error(`No se encontró el botón "${text}"`);
    return button;
  }

  function pointer(canvas: HTMLCanvasElement, type: string, x: number, y: number): void {
    canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));
  }

  it('warns and stays open when accepting without strokes', async () => {
    const fixture = await createPad();
    const accepted = vi.fn();
    fixture.componentInstance.accepted.subscribe(accepted);

    buttonOf(fixture, 'Aceptar').click();
    fixture.detectChanges();

    expect(accepted).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Dibuja tu firma antes de continuar.');
  });

  it('emits the PNG data URL after drawing and accepting', async () => {
    const fixture = await createPad();
    const accepted = vi.fn();
    fixture.componentInstance.accepted.subscribe(accepted);

    const canvas = canvasOf(fixture);
    pointer(canvas, 'pointerdown', 20, 20);
    pointer(canvas, 'pointermove', 60, 40);
    pointer(canvas, 'pointerup', 60, 40);
    buttonOf(fixture, 'Aceptar').click();

    expect(accepted).toHaveBeenCalledTimes(1);
    expect(accepted).toHaveBeenCalledWith('data:image/png;base64,AAAA');
  });

  it('discards strokes when clearing and requires drawing again', async () => {
    const fixture = await createPad();
    const accepted = vi.fn();
    fixture.componentInstance.accepted.subscribe(accepted);

    const canvas = canvasOf(fixture);
    pointer(canvas, 'pointerdown', 20, 20);
    pointer(canvas, 'pointerup', 20, 20);
    buttonOf(fixture, 'Limpiar').click();
    buttonOf(fixture, 'Aceptar').click();
    fixture.detectChanges();

    expect(accepted).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Dibuja tu firma antes de continuar.');
  });

  it('shows an error and keeps the modal open when the canvas cannot be prepared', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementationOnce(() => null);
    const fixture = await createPad();

    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No fue posible preparar el lienzo de firma.');
  });

  it('emits cancel on the cancel button, backdrop and Escape', async () => {
    const fixture = await createPad();
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);

    buttonOf(fixture, 'Cancelar').click();
    ((fixture.nativeElement as HTMLElement).querySelector('.signature-backdrop') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(cancelled).toHaveBeenCalledTimes(3);
  });
});
