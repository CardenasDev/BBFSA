import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ContractGenerationData, ContractGenerationResponse } from '../models/contract-generation.models';

export interface WorkerSignatureResponse {
  success: boolean;
  message: string;
  data: { id_empleado_contrato: number; firma_trabajador_url: string };
}

export interface SavedWorkerSignature {
  id_empleado_contrato: number;
  firma_trabajador_url: string;
}

/** Resuelve la URL relativa publicada por backend contra la URL base del servidor. */
export function resolveContractSignatureUrl(publicUrl?: string | null): string | null {
  const value = publicUrl?.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `${environment.backendUrl.replace(/\/$/, '')}/${value.replace(/^\//, '')}`;
}

@Injectable({ providedIn: 'root' })
export class ContractService {
  private readonly http = inject(HttpClient);
  private readonly contractingUrl = `${environment.apiUrl}/contracting`;

  getContractGenerationData(employeeContractId: number): Observable<ContractGenerationData> {
    return this.http
      .get<ContractGenerationResponse>(`${this.contractingUrl}/contracts/${employeeContractId}/generation-data`)
      .pipe(map((response) => response.data));
  }

  saveWorkerSignature(employeeContractId: number, firmaDataUrl: string): Observable<SavedWorkerSignature> {
    return this.http
      .post<WorkerSignatureResponse>(`${this.contractingUrl}/contracts/${employeeContractId}/worker-signature`, {
        firma: firmaDataUrl,
      })
      .pipe(map((response) => response.data));
  }
}
