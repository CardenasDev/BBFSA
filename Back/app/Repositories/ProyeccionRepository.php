<?php

namespace App\Repositories;

use App\Exceptions\ApiException;

class ProyeccionRepository extends StoredProcedureRepository
{
    /* ----------------------------------------------------------------
     * Variedades
     * ---------------------------------------------------------------- */

    public function variedadesList(bool $includeInactive = false): array
    {
        try {
            return $this->call('SP_BBF_PROY_VARIEDADES_LISTAR', [(int) $includeInactive]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al listar variedades: ' . $e->getMessage(), 500);
        }
    }

    public function saveVariedad(?int $id, string $nombre, string $color, ?string $codigoHex, bool $activo): array
    {
        try {
            return $this->first('SP_BBF_PROY_VARIEDAD_GUARDAR', [
                $id ?: null,
                $nombre,
                $color,
                $codigoHex,
                (int) $activo,
            ]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al guardar variedad: ' . $e->getMessage(), 500);
        }
    }

    public function setVariedadActivo(int $id, bool $activo): void
    {
        try {
            foreach ($this->variedadesList(true) as $variedad) {
                if ((int) ($variedad['id_variedad'] ?? 0) === $id) {
                    $this->saveVariedad(
                        $id,
                        (string) $variedad['nombre'],
                        (string) $variedad['color'],
                        $variedad['codigo_hex'] ?? null,
                        $activo,
                    );
                    return;
                }
            }

            throw new ApiException('Variedad no encontrada.', 404);
        } catch (ApiException $e) {
            throw $e;
        } catch (\Throwable $e) {
            throw new ApiException('Error al cambiar estado de variedad: ' . $e->getMessage(), 500);
        }
    }

    /* ----------------------------------------------------------------
     * Bloques
     * ---------------------------------------------------------------- */

    public function bloquesList(bool $includeInactive = false): array
    {
        try {
            return $this->call('SP_BBF_PROY_BLOQUES_LISTAR', [(int) $includeInactive]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al listar bloques: ' . $e->getMessage(), 500);
        }
    }

    public function saveBloque(?int $id, string $nombre, bool $activo): array
    {
        try {
            return $this->first('SP_BBF_PROY_BLOQUE_GUARDAR', [
                $id ?: null,
                $nombre,
                (int) $activo,
            ]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al guardar bloque: ' . $e->getMessage(), 500);
        }
    }

    public function setBloqueActivo(int $id, bool $activo): void
    {
        try {
            foreach ($this->bloquesList(true) as $bloque) {
                if ((int) ($bloque['id_bloque'] ?? 0) === $id) {
                    $this->saveBloque($id, (string) $bloque['nombre'], $activo);
                    return;
                }
            }

            throw new ApiException('Bloque no encontrado.', 404);
        } catch (ApiException $e) {
            throw $e;
        } catch (\Throwable $e) {
            throw new ApiException('Error al cambiar estado de bloque: ' . $e->getMessage(), 500);
        }
    }

    public function bloqueVariedadesList(int $idBloque): array
    {
        try {
            return $this->call('SP_BBF_PROY_BLOQUE_VARIEDADES_LISTAR', [$idBloque]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al listar variedades del bloque: ' . $e->getMessage(), 500);
        }
    }

    public function saveBloqueVariedad(?int $id, int $idBloque, int $idVariedad, int $numeroRealCamas, bool $activo): array
    {
        try {
            return $this->first('SP_BBF_PROY_BLOQUE_VARIEDAD_GUARDAR', [
                $id ?: null,
                $idBloque,
                $idVariedad,
                $numeroRealCamas,
                (int) $activo,
            ]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al guardar variedad del bloque: ' . $e->getMessage(), 500);
        }
    }

    public function deleteBloqueVariedad(int $id): void
    {
        try {
            $this->first('SP_BBF_PROY_BLOQUE_VARIEDAD_ELIMINAR', [$id]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al eliminar variedad del bloque: ' . $e->getMessage(), 500);
        }
    }

    /* ----------------------------------------------------------------
     * Semanas
     * ---------------------------------------------------------------- */

    public function semanasList(): array
    {
        try {
            return $this->call('SP_BBF_PROY_SEMANAS_LISTAR', []);
        } catch (\Throwable $e) {
            throw new ApiException('Error al listar semanas: ' . $e->getMessage(), 500);
        }
    }

    public function semanaExists(int $anio, int $numeroSemana, ?int $excludeId = null): bool
    {
        foreach ($this->semanasList() as $semana) {
            if (
                (int) ($semana['anio'] ?? 0) === $anio
                && (int) ($semana['numero_semana'] ?? 0) === $numeroSemana
                && (int) ($semana['id_proyeccion_semana'] ?? 0) !== $excludeId
            ) {
                return true;
            }
        }

        return false;
    }

    public function semanaById(int $id): ?array
    {
        try {
            $rows = $this->call('SP_BBF_PROY_SEMANAS_LISTAR', []);
            foreach ($rows as $row) {
                if ((int) ($row['id_proyeccion_semana'] ?? 0) === $id) {
                    return $row;
                }
            }
            return null;
        } catch (\Throwable $e) {
            throw new ApiException('Error al obtener semana: ' . $e->getMessage(), 500);
        }
    }

    public function saveSemana(?int $id, int $anio, int $numeroSemana, ?string $nombreSemana, string $fechaInicio, ?string $fechaFin, string $estado, ?string $observaciones, int $usuarioCrea): array
    {
        try {
            return $this->first('SP_BBF_PROY_SEMANA_GUARDAR', [
                $id ?: null,
                $anio,
                $numeroSemana,
                $nombreSemana,
                $fechaInicio,
                $fechaFin,
                $estado,
                $observaciones,
                $usuarioCrea,
            ]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al guardar semana: ' . $e->getMessage(), 500);
        }
    }

    public function setSemanaEstado(int $id, string $estado): void
    {
        $semana = $this->semanaById($id);
        if (! $semana) {
            throw new ApiException('Semana de proyección no encontrada.', 404);
        }

        $this->saveSemana(
            $id,
            (int) ($semana['anio'] ?? 0),
            (int) ($semana['numero_semana'] ?? 0),
            $semana['nombre_semana'] ?? null,
            (string) ($semana['fecha_inicio'] ?? ''),
            $semana['fecha_fin'] ?? null,
            $estado,
            $semana['observaciones'] ?? null,
            (int) ($semana['id_usuario_crea'] ?? 0),
        );
    }

    /* ----------------------------------------------------------------
     * Muestras
     * ---------------------------------------------------------------- */

    public function muestrasBySemanaYBloque(int $idProyeccionSemana, int $idBloque): array
    {
        try {
            return $this->call('SP_BBF_PROY_MUESTRAS_LISTAR', [$idProyeccionSemana, $idBloque]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al listar muestras: ' . $e->getMessage(), 500);
        }
    }

    public function saveMuestra(int $idProyeccionSemana, int $idBloque, int $numeroEspacio, int $valor): array
    {
        try {
            return $this->first('SP_BBF_PROY_MUESTRA_GUARDAR', [
                $idProyeccionSemana,
                $idBloque,
                $numeroEspacio,
                $valor,
            ]);
        } catch (\Throwable $e) {
            throw new ApiException('Error al guardar muestra: ' . $e->getMessage(), 500);
        }
    }

    public function inicializarMuestrasSemana(int $idProyeccionSemana): int
    {
        try {
            $result = $this->first('SP_BBF_PROY_SEMANA_INICIAR_MUESTRAS', [$idProyeccionSemana]);
            return (int) ($result['muestras_inicializadas'] ?? 0);
        } catch (\Throwable $e) {
            throw new ApiException('Error al inicializar muestras: ' . $e->getMessage(), 500);
        }
    }

    /* ----------------------------------------------------------------
     * Proyección calculada (FR-6, FR-7, FR-9, FR-10)
     * ---------------------------------------------------------------- */

    public function proyeccionCalculada(int $idProyeccionSemana): array
    {
        try {
            $semana = $this->semanaById($idProyeccionSemana);
            if (! $semana) {
                throw new ApiException('Semana de proyección no encontrada.', 404);
            }

            $detalle = [];
            $totalSemanal = 0.0;
            $totalesPorVariedad = [];
            $totalesPorColor = [];

            foreach ($this->call('SP_BBF_PROY_CALCULADA', [$idProyeccionSemana]) as $bloque) {
                $idBloque = (int) ($bloque['id_bloque'] ?? 0);
                $valores = array_fill(1, 8, 0);

                $espacios = explode(',', (string) ($bloque['espacios'] ?? ''));
                $muestras = explode(',', (string) ($bloque['valores'] ?? ''));
                foreach ($espacios as $index => $espacio) {
                    $numeroEspacio = (int) $espacio;
                    if ($numeroEspacio >= 1 && $numeroEspacio <= 8 && isset($muestras[$index])) {
                        $valores[$numeroEspacio] = (int) $muestras[$index];
                    }
                }

                $suma = array_sum($valores);
                $promedio = $suma / 8;
                $numeroRealCamas = (int) ($bloque['numero_real_camas'] ?? 0);
                $proyeccionBloque = $promedio * $numeroRealCamas;

                $totalSemanal += $proyeccionBloque;

                $variedad = (string) ($bloque['variedad'] ?? '');
                $color = (string) ($bloque['color'] ?? '');

                if (! isset($totalesPorVariedad[$variedad])) {
                    $totalesPorVariedad[$variedad] = 0.0;
                }
                $totalesPorVariedad[$variedad] += $proyeccionBloque;

                if (! isset($totalesPorColor[$color])) {
                    $totalesPorColor[$color] = 0.0;
                }
                $totalesPorColor[$color] += $proyeccionBloque;

                $detalle[] = [
                    'id_bloque' => $idBloque,
                    'nombre_bloque' => (string) ($bloque['nombre_bloque'] ?? ''),
                    'id_bloque_variedad' => (int) ($bloque['id_bloque_variedad'] ?? 0),
                    'id_variedad' => (int) ($bloque['id_variedad'] ?? 0),
                    'variedad' => $variedad,
                    'color' => $color,
                    'numero_real_camas' => $numeroRealCamas,
                    'muestras' => array_values($valores),
                    'promedio_muestra' => round($promedio, 4),
                    'proyeccion_bloque' => round($proyeccionBloque, 4),
                ];
            }

            usort($detalle, static fn (array $a, array $b): int => [$a['nombre_bloque'], $a['variedad']] <=> [$b['nombre_bloque'], $b['variedad']]);
            $totalRojo = array_sum(array_filter(
                $totalesPorColor,
                static fn (float $total, string $color): bool => strtolower($color) === 'rojo',
                ARRAY_FILTER_USE_BOTH,
            ));

            return [
                'id_proyeccion_semana' => $idProyeccionSemana,
                'anio' => (int) ($semana['anio'] ?? 0),
                'numero_semana' => (int) ($semana['numero_semana'] ?? 0),
                'nombre_semana' => $semana['nombre_semana'] ?? null,
                'fecha_inicio' => $semana['fecha_inicio'] ?? null,
                'fecha_fin' => $semana['fecha_fin'] ?? null,
                'estado' => $semana['estado'] ?? null,
                'total_semanal' => round($totalSemanal, 4),
                'total_rojo' => round($totalRojo, 4),
                'totales_por_variedad' => array_map(static fn (float $v) => round($v, 4), $totalesPorVariedad),
                'totales_por_color' => array_map(static fn (float $v) => round($v, 4), $totalesPorColor),
                'bloques' => $detalle,
            ];
        } catch (ApiException $e) {
            throw $e;
        } catch (\Throwable $e) {
            throw new ApiException('Error al calcular proyección: ' . $e->getMessage(), 500);
        }
    }
}
