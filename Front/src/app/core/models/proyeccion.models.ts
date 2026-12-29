export interface Variedad {
  id_variedad: number;
  nombre: string;
  color: string;
  codigo_hex: string | null;
  activo: boolean;
}

export interface BloqueVariedad {
  id_bloque_variedad: number;
  id_bloque: number;
  id_variedad: number;
  variedad: string;
  color: string;
  numero_real_camas: number;
  activo: boolean;
}

export interface Bloque {
  id_bloque: number;
  id_bloque_variedad: number | null;
  nombre: string;
  id_variedad: number;
  variedad: string;
  color: string;
  numero_real_camas: number;
  activo: boolean;
}

export interface Semana {
  id_proyeccion_semana: number;
  anio: number;
  numero_semana: number;
  nombre_semana: string | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  estado: string;
  observaciones: string | null;
  id_usuario_crea: number;
}

export interface Muestra {
  id_muestra: number;
  id_proyeccion_semana: number;
  id_bloque: number;
  numero_espacio: number;
  valor: number;
}

export interface ProyeccionBloqueDetalle {
  id_bloque: number;
  nombre_bloque: string;
  id_variedad: number;
  variedad: string;
  color: string;
  numero_real_camas: number;
  muestras: number[];
  promedio_muestra: number;
  proyeccion_bloque: number;
}

export interface ProyeccionCalculada {
  id_proyeccion_semana: number;
  anio: number;
  numero_semana: number;
  nombre_semana: string | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  estado: string | null;
  total_semanal: number;
  total_rojo: number;
  totales_por_variedad: Record<string, number>;
  totales_por_color: Record<string, number>;
  bloques: ProyeccionBloqueDetalle[];
}

// Payloads de entrada
export interface SaveVariedadPayload {
  id_variedad?: number;
  nombre: string;
  color: string;
  codigo_hex?: string | null;
  activo?: boolean;
}

export interface SaveBloquePayload {
  id_bloque?: number;
  nombre: string;
  id_variedad: number;
  numero_real_camas: number;
  activo?: boolean;
}

export interface SaveBloqueVariedadPayload {
  id_variedad: number;
  numero_real_camas: number;
  activo?: boolean;
}

export interface SaveSemanaPayload {
  id_proyeccion_semana?: number;
  anio: number;
  numero_semana: number;
  nombre_semana?: string | null;
  fecha_inicio: string;
  fecha_fin?: string | null;
  estado?: string;
  observaciones?: string | null;
}

export interface SaveMuestraPayload {
  id_proyeccion_semana: number;
  id_bloque: number;
  numero_espacio: number;
  valor: number;
}
