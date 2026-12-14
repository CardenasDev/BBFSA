import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService } from '../../core/services/auth.service';
import { AdminLayoutComponent } from '../../layout/admin-layout.component';

describe('limpieza navigation and guards', () => {
  it('protects the limpieza route with ARCHIVOS_LIMPIEZA_VER', () => {
    const admin = routes.find((route) => route.path === 'admin');
    const children = admin?.children ?? [];
    expect(children.find((route) => route.path === 'parameters/limpieza')?.data?.['permissions'])
      .toEqual(['ARCHIVOS_LIMPIEZA_VER']);
  });

  it('only exposes the Limpieza menu entry with ARCHIVOS_LIMPIEZA_VER', async () => {
    const granted = new Set<string>(['PARAMETROS_VER']);

    await TestBed.configureTestingModule({
      imports: [AdminLayoutComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: {
          hasAnyPermission: (codes: string[]) => codes.some((code) => granted.has(code)),
          hasPermission: (code: string) => granted.has(code),
          currentUser: () => null,
          logout: () => of(undefined),
        } },
      ],
    }).compileComponents();

    const component = TestBed.createComponent(AdminLayoutComponent).componentInstance;
    const labels = () => component.visibleItems().flatMap((item) => [item.label, ...(item.children ?? []).map((child) => child.label)]);

    expect(labels()).not.toContain('Limpieza');
    granted.add('ARCHIVOS_LIMPIEZA_VER');
    expect(labels()).toContain('Limpieza');
  });
});
