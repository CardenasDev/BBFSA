import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api.models';
import {
  Bloque,
  Muestra,
  ProyeccionCalculada,
  Semana,
  Variedad,
  SaveBloquePayload,
  SaveMuestraPayload,
  SaveSemanaPayload,
  SaveVariedadPayload,
} from '../models/proyeccion.models';

@Injectable({ providedIn: 'root' })
export class ProyeccionService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/proyeccion`;

  /* ----------------------------------------------------------------
   * Variedades
   * ---------------------------------------------------------------- */

  listVariedades(includeInactive = false): Observable<Variedad[]> {
    return this.http
      .get<ApiResponse<Variedad[]>>(`${this.base}/variedades`, {
        params: { includeInactive: String(includeInactive) },
      })
      .pipe(map((r) => r.data ?? []));
  }

  createVariedad(payload: SaveVariedadPayload): Observable<Variedad> {
    return this.http
      .post<ApiResponse<Variedad>>(`${this.base}/variedades`, payload)
      .pipe(map((r) => r.data));
  }

  updateVariedad(id: number, payload: SaveVariedadPayload): Observable<Variedad> {
    return this.http
      .put<ApiResponse<Variedad>>(`${this.base}/variedades/${id}`, payload)
      .pipe(map((r) => r.data));
  }

  toggleVariedadEstado(id: number, activo: boolean): Observable<void> {
    return this.http
      .patch<ApiResponse<null>>(`${this.base}/variedades/${id}/estado`, { activo })
      .pipe(map(() => undefined));
  }

  /* ----------------------------------------------------------------
   * Bloques
   * ---------------------------------------------------------------- */

  listBloques(includeInactive = false): Observable<Bloque[]> {
    return this.http
      .get<ApiResponse<Bloque[]>>(`${this.base}/bloques`, {
        params: { includeInactive: String(includeInactive) },
      })
      .pipe(map((r) => r.data ?? []));
  }

  createBloque(payload: SaveBloquePayload): Observable<Bloque> {
    return this.http
      .post<ApiResponse<Bloque>>(`${this.base}/bloques`, payload)
      .pipe(map((r) => r.data));
  }

  updateBloque(id: number, payload: SaveBloquePayload): Observable<Bloque> {
    return this.http
      .put<ApiResponse<Bloque>>(`${this.base}/bloques/${id}`, payload)
      .pipe(map((r) => r.data));
  }

  toggleBloqueEstado(id: number, activo: boolean): Observable<void> {
    return this.http
      .patch<ApiResponse<null>>(`${this.base}/bloques/${id}/estado`, { activo })
      .pipe(map(() => undefined));
  }

  /* ----------------------------------------------------------------
   * Semanas
   * ---------------------------------------------------------------- */

  listSemanas(): Observable<Semana[]> {
    return this.http
      .get<ApiResponse<Semana[]>>(`${this.base}/semanas`)
      .pipe(map((r) => r.data ?? []));
  }

  createSemana(payload: SaveSemanaPayload): Observable<Semana> {
    return this.http
      .post<ApiResponse<Semana>>(`${this.base}/semanas`, payload)
      .pipe(map((r) => r.data));
  }

  getSemana(id: number): Observable<Semana> {
    return this.http
      .get<ApiResponse<Semana>>(`${this.base}/semanas/${id}`)
      .pipe(map((r) => r.data));
  }

  cambiarEstadoSemana(id: number, estado: string): Observable<void> {
    return this.http
      .patch<ApiResponse<null>>(`${this.base}/semanas/${id}/estado`, { estado })
      .pipe(map(() => undefined));
  }

  iniciarMuestras(id: number): Observable<{ muestras_inicializadas: number }> {
    return this.http
      .post<ApiResponse<{ muestras_inicializadas: number }>>(
        `${this.base}/semanas/${id}/iniciar-muestras`,
        {},
      )
      .pipe(map((r) => r.data));
  }

  /* ----------------------------------------------------------------
   * Muestras
   * ---------------------------------------------------------------- */

  listMuestras(
    idProyeccionSemana: number,
    idBloque: number,
  ): Observable<Muestra[]> {
    return this.http
      .get<ApiResponse<Muestra[]>>(
        `${this.base}/semanas/${idProyeccionSemana}/bloques/${idBloque}/muestras`,
      )
      .pipe(map((r) => r.data ?? []));
  }

  saveMuestra(payload: SaveMuestraPayload): Observable<Muestra> {
    return this.http
      .post<ApiResponse<Muestra>>(`${this.base}/muestras`, payload)
      .pipe(map((r) => r.data));
  }

  /* ----------------------------------------------------------------
   * Proyección calculada
   * ---------------------------------------------------------------- */

  getProyeccionCalculada(id: number): Observable<ProyeccionCalculada> {
    return this.http
      .get<ApiResponse<ProyeccionCalculada>>(`${this.base}/semanas/${id}/proyeccion`)
      .pipe(map((r) => r.data));
  }
}
