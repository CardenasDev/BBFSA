import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ContractService, resolveContractSignatureUrl } from './contract.service';

describe('ContractService worker signature', () => {
  function setup(): { service: ContractService; http: HttpTestingController } {
    TestBed.configureTestingModule({
      providers: [ContractService, provideHttpClient(), provideHttpClientTesting()],
    });

    return {
      service: TestBed.inject(ContractService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('posts the PNG data URL to the worker-signature endpoint', () => {
    const { service, http } = setup();
    const dataUrl = 'data:image/png;base64,AAAA';

    service.saveWorkerSignature(7, dataUrl).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/contracting/contracts/7/worker-signature`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ firma: dataUrl });
    request.flush({
      success: true,
      message: 'ok',
      data: { id_empleado_contrato: 7, firma_trabajador_url: '/uploads/contracts/7/firma.png' },
    });
    http.verify();
  });

  it('resolves relative signature URLs against the backend base URL', () => {
    expect(resolveContractSignatureUrl('/uploads/contracts/7/firma.png')).toBe(
      `${environment.backendUrl}/uploads/contracts/7/firma.png`,
    );
    expect(resolveContractSignatureUrl('https://cdn.example.com/firma.png')).toBe('https://cdn.example.com/firma.png');
    expect(resolveContractSignatureUrl(null)).toBeNull();
  });
});
