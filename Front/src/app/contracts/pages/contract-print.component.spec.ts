import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ContractGenerationData } from '../models/contract-generation.models';
import { ContractService } from '../services/contract.service';
import { ContractPrintComponent } from './contract-print.component';

function buildData(signatureUrl?: string, contractTypeId = 4): ContractGenerationData {
  return {
    empresa: { razonSocial: 'BBF S.A.S', nit: '900000000-1' },
    empleado: {
      nombre_completo: 'Juan Perez',
      tipo_documento: 'Cédula de ciudadanía',
      numero_documento: '123456789',
      direccion_residencia: 'Calle 10 # 10 - 10',
    },
    contrato: {
      id_tipo_contrato: contractTypeId,
      cargo: 'Operario',
      salario_base: 1423500,
      fecha_inicio: '2026-07-23',
      objeto_obra_labor: 'Corte de flor',
      clausula_funciones: '1. Cortar la flor.',
      numero_contrato: 'CT-2026-014',
    },
    firmas: {
      ciudad_firma: 'Gachancipá',
      fecha_firma_texto: '23 de julio de 2026',
      ...(signatureUrl ? { firma_trabajador_url: signatureUrl } : {}),
    },
    parametros: {
      plantilla: { id_tipo_contrato: contractTypeId, codigo_formato: 'BBTH-F-014' },
      reemplazos: { CODIGO_FORMATO: 'BBTH-F-014' },
    },
  };
}

describe('ContractPrintComponent firma digital', () => {
  let saveWorkerSignature: ReturnType<typeof vi.fn>;

  async function setup(initialSignatureUrl?: string, canEdit = true, contractTypeId = 4) {
    saveWorkerSignature = vi.fn(() =>
      of({ id_empleado_contrato: 7, firma_trabajador_url: '/uploads/contracts/7/firma_nueva.png' }),
    );

    await TestBed.configureTestingModule({
      imports: [ContractPrintComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '7' } } } },
        { provide: AuthService, useValue: { hasPermission: () => canEdit } },
        {
          provide: ContractService,
          useValue: {
            getContractGenerationData: () => of(buildData(initialSignatureUrl, contractTypeId)),
            saveWorkerSignature,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ContractPrintComponent);
    fixture.detectChanges();
    return fixture;
  }

  function printButtonOf(fixture: ReturnType<typeof TestBed.createComponent<ContractPrintComponent>>): HTMLButtonElement {
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.print-toolbar button'));
    const button = buttons.find((item) => item.textContent?.trim() === 'Firma digital');
    if (!button) throw new Error('No se encontró el botón "Firma digital"');
    return button as HTMLButtonElement;
  }

  it('loads the saved signature from the backend and renders it in the printable document', async () => {
    const fixture = await setup('/uploads/contracts/7/firma_guardada.png');

    expect((fixture.nativeElement as HTMLElement).querySelector('img.worker-signature')).not.toBeNull();
    expect(printButtonOf(fixture)).toBeDefined();
  });

  it.each([2, 3])('renders a saved signature for contract type %s', async (contractTypeId) => {
    const fixture = await setup('/uploads/contracts/7/firma_guardada.png', true, contractTypeId);

    expect((fixture.nativeElement as HTMLElement).querySelector('img.worker-signature')).not.toBeNull();
  });

  it('does not allow opening or saving a signature without edit permission', async () => {
    const fixture = await setup(undefined, false);
    const component = fixture.componentInstance;

    component.openSignaturePad();
    component.saveSignature('data:image/png;base64,AAAA');
    fixture.detectChanges();

    expect(component.signaturePadOpen()).toBe(false);
    expect(saveWorkerSignature).not.toHaveBeenCalled();
  });

  it('keeps the print toolbar and the signature pad hidden in print media', async () => {
    await setup();
    const styles = (ContractPrintComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');

    expect(styles).toContain('@media print');
    expect(styles).toMatch(/\.print-toolbar[^{]*\{[^}]*display:\s*none\s*!important/s);
    expect(styles).toMatch(/app-contract-signature-pad[^{]*\{[^}]*display:\s*none\s*!important/s);
  });

  it('replaces the signature and closes the modal after a successful save', async () => {
    const fixture = await setup('/uploads/contracts/7/firma_anterior.png');
    const component = fixture.componentInstance;

    component.openSignaturePad();
    fixture.detectChanges();
    expect(component.signaturePadOpen()).toBe(true);

    component.saveSignature('data:image/png;base64,AAAA');
    fixture.detectChanges();

    expect(saveWorkerSignature).toHaveBeenCalledWith(7, 'data:image/png;base64,AAAA');
    expect(component.signaturePadOpen()).toBe(false);
    expect(component.contractData()?.firmas.firma_trabajador_url).toBe('/uploads/contracts/7/firma_nueva.png');
    expect((fixture.nativeElement as HTMLElement).querySelector('img.worker-signature')?.getAttribute('src'))
      .toContain('/uploads/contracts/7/firma_nueva.png');
  });

  it('preserves the previous signature and shows the error when saving fails', async () => {
    const fixture = await setup('/uploads/contracts/7/firma_anterior.png');
    const component = fixture.componentInstance;
    saveWorkerSignature.mockReturnValue(throwError(() => new HttpErrorResponse({ error: { message: 'No se pudo guardar' } })));

    component.openSignaturePad();
    component.saveSignature('data:image/png;base64,AAAA');
    fixture.detectChanges();

    expect(component.signaturePadOpen()).toBe(true);
    expect(component.signatureError()).toBe('No se pudo guardar');
    expect(component.contractData()?.firmas.firma_trabajador_url).toBe('/uploads/contracts/7/firma_anterior.png');
  });
});
