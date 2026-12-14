import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { ParametersService } from '../../core/services/parameters.service';
import { CleanupFile } from '../../core/models/api.models';
import { ParametersLimpiezaComponent } from './limpieza.component';

describe('ParametersLimpiezaComponent', () => {
  let fixture: ComponentFixture<ParametersLimpiezaComponent>;
  let component: ParametersLimpiezaComponent;
  let service: { listCleanupFiles: ReturnType<typeof vi.fn>; previewCleanupFile: ReturnType<typeof vi.fn>; deleteCleanupFiles: ReturnType<typeof vi.fn> };

  const referenced: CleanupFile = {
    ruta: 'uploads/novelties/a.pdf',
    nombre: 'a.pdf',
    origen: 'PUBLICO',
    fecha_mtime: '2020-01-01 10:00:00',
    peso_bytes: 1024,
    mime_type: 'application/pdf',
    referenciado: true,
    tablas_referencia: ['bbf_novedad_evidencias'],
    preview_url: 'http://localhost/uploads/novelties/a.pdf',
  };

  beforeEach(async () => {
    service = {
      listCleanupFiles: vi.fn().mockReturnValue(of([referenced])),
      previewCleanupFile: vi.fn().mockReturnValue(of(new Blob(['%PDF-1.4'], { type: 'application/pdf' }))),
      deleteCleanupFiles: vi.fn().mockReturnValue(of({ eliminados: 1, fallidos: [] })),
    };

    await TestBed.configureTestingModule({
      imports: [ParametersLimpiezaComponent],
      providers: [
        { provide: ParametersService, useValue: service },
        { provide: AuthService, useValue: {
          hasPermission: (code: string) => ['ARCHIVOS_LIMPIEZA_VER', 'ARCHIVOS_LIMPIEZA_ELIMINAR'].includes(code),
        } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ParametersLimpiezaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists files by date and marks referenced ones', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('a.pdf');
    expect(text).toContain('Referenciado');
    expect(service.listCleanupFiles).toHaveBeenCalled();
  });

  it('opens public files through a direct link', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    component.openPreview(referenced);
    expect(open).toHaveBeenCalledWith(referenced.preview_url, '_blank', 'noopener,noreferrer');
    open.mockRestore();
  });

  it('warns about referenced files and deletes only after confirmation', () => {
    const checkbox: HTMLInputElement = fixture.nativeElement.querySelector('input[type="checkbox"]');
    checkbox.click();
    fixture.detectChanges();

    const deleteButton: HTMLButtonElement = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('button'),
    ).find((button) => button.textContent?.includes('Eliminar seleccionados'))!;
    deleteButton.click();
    fixture.detectChanges();

    const dialogText: string = fixture.nativeElement.querySelector('.feedback-dialog').textContent;
    expect(dialogText).toContain('a.pdf');
    expect(dialogText).toContain('referenciados en la BD');
    expect(service.deleteCleanupFiles).not.toHaveBeenCalled();

    const confirmButton: HTMLButtonElement = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('.feedback-dialog button'),
    ).find((button) => button.textContent?.includes('Eliminar definitivamente'))!;
    confirmButton.click();
    fixture.detectChanges();

    expect(service.deleteCleanupFiles).toHaveBeenCalledWith(['uploads/novelties/a.pdf']);
  });
});
