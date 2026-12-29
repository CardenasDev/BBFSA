<?php

namespace App\Repositories;

use Illuminate\Support\Facades\DB;

class ProyeccionRepository
{
    /* ----------------------------------------------------------------
     * Variedades
     * ---------------------------------------------------------------- */

    public function variedadesList(bool $includeInactive = false): array
    {
        $sql = 'SELECT id_variedad, nombre, color, codigo_hex, activo
                FROM bbf_proyeccion_variedades
                WHERE 1=1 ' . ($includeInactive ? '' : 'AND activo = 1') . '
                ORDER BY nombre ASC';

        return DB::select($sql);
    }

    public function saveVariedad(?int $id, string $nombre, string $color, ?string $codigoHex, bool $activo): array
    {
        $existing = $this->variedadByNombre($nombre);
        if ($existing && (int) ($existing['id_variedad'] ?? 0) !== (int) $id) {
            throw new \App\Exceptions\ApiException('Ya existe una variedad con este nombre.', 422);
        }

        if ($id) {
            DB::update(
                'UPDATE bbf_proyeccion_variedades SET nombre = ?, color = ?, codigo_hex = ?, activo = ? WHERE id_variedad = ?',
                [$nombre, $color, $codigoHex, (int) $activo, $id]
            );
            return ['id_variedad' => $id, 'nombre' => $nombre, 'color' => $color, 'codigo_hex' => $codigoHex, 'activo' => $activo];
        }

        $insertId = DB::insert(
            'INSERT INTO bbf_proyeccion_variedades (nombre, color, codigo_hex, activo) VALUES (?, ?, ?, ?)',
            [$nombre, $color, $codigoHex, (int) $activo]
        );

        return ['id_variedad' => (int) $insertId, 'nombre' => $nombre, 'color' => $color, 'codigo_hex' => $codigoHex, 'activo' => $activo];
    }

    public function setVariedadActivo(int $id, bool $activo): void
    {
        DB::update('UPDATE bbf_proyeccion_variedades SET activo = ? WHERE id_variedad = ?', [(int) $activo, $id]);
    }

    private function variedadByNombre(string $nombre): ?array
    {
        $row = DB::select('SELECT id_variedad, nombre FROM bbf_proyeccion_variedades WHERE nombre = ? LIMIT 1', [$nombre]);
        return $row ? (array) $row[0] : null;
    }

    /* ----------------------------------------------------------------
     * Bloques
     * ---------------------------------------------------------------- */

    public function bloquesList(bool $includeInactive = false): array
    {
        $sql = 'SELECT b.id_bloque, b.nombre, b.id_variedad, v.nombre AS variedad, v.color AS color,
                       b.numero_real_camas, b.activo
                FROM bbf_proyeccion_bloques b
                INNER JOIN bbf_proyeccion_variedades v ON v.id_variedad = b.id_variedad
                WHERE 1=1 ' . ($includeInactive ? '' : 'AND b.activo = 1 AND v.activo = 1') . '
                ORDER BY b.nombre ASC';

        return DB::select($sql);
    }

    public function saveBloque(?int $id, string $nombre, int $idVariedad, int $numeroRealCamas, bool $activo): array
    {
        $existing = $this->bloqueByNombre($nombre);
        if ($existing && (int) ($existing['id_bloque'] ?? 0) !== (int) $id) {
            throw new \App\Exceptions\ApiException('Ya existe un bloque con este nombre.', 422);
        }

        if ($id) {
            DB::update(
                'UPDATE bbf_proyeccion_bloques SET nombre = ?, id_variedad = ?, numero_real_camas = ?, activo = ? WHERE id_bloque = ?',
                [$nombre, $idVariedad, $numeroRealCamas, (int) $activo, $id]
            );
            return ['id_bloque' => $id, 'nombre' => $nombre, 'id_variedad' => $idVariedad, 'numero_real_camas' => $numeroRealCamas, 'activo' => $activo];
        }

        $insertId = DB::insert(
            'INSERT INTO bbf_proyeccion_bloques (nombre, id_variedad, numero_real_camas, activo) VALUES (?, ?, ?, ?)',
            [$nombre, $idVariedad, $numeroRealCamas, (int) $activo]
        );

        return ['id_bloque' => (int) $insertId, 'nombre' => $nombre, 'id_variedad' => $idVariedad, 'numero_real_camas' => $numeroRealCamas, 'activo' => $activo];
    }

    public function setBloqueActivo(int $id, bool $activo): void
    {
        DB::update('UPDATE bbf_proyeccion_bloques SET activo = ? WHERE id_bloque = ?', [(int) $activo, $id]);
    }

    private function bloqueByNombre(string $nombre): ?array
    {
        $row = DB::select('SELECT id_bloque, nombre FROM bbf_proyeccion_bloques WHERE nombre = ? LIMIT 1', [$nombre]);
        return $row ? (array) $row[0] : null;
    }

    /* ----------------------------------------------------------------
     * Semanas
     * ---------------------------------------------------------------- */

    public function semanasList(): array
    {
        $sql = 'SELECT id_proyeccion_semana, anio, numero_semana, nombre_semana, fecha_inicio, fecha_fin,
                       estado, observaciones, id_usuario_crea, eliminado, created_at, updated_at
                FROM bbf_proyecciones_semanales
                WHERE eliminado = 0
                ORDER BY anio DESC, numero_semana DESC';

        return DB::select($sql);
    }

    public function semanaById(int $id): ?array
    {
        $rows = DB::select(
            'SELECT id_proyeccion_semana, anio, numero_semana, nombre_semana, fecha_inicio, fecha_fin,
                    estado, observaciones, id_usuario_crea, eliminado, created_at, updated_at
             FROM bbf_proyecciones_semanales
             WHERE id_proyeccion_semana = ? AND eliminado = 0',
            [$id]
        );
        return $rows ? (array) $rows[0] : null;
    }

    public function semanaExists(int $anio, int $numeroSemana, ?int $excludeId = null): bool
    {
        $sql = 'SELECT COUNT(*) AS total FROM bbf_proyecciones_semanales WHERE anio = ? AND numero_semana = ? AND eliminado = 0';
        $params = [$anio, $numeroSemana];

        if ($excludeId) {
            $sql .= ' AND id_proyeccion_semana != ?';
            $params[] = $excludeId;
        }

        $row = DB::select($sql, $params)[0] ?? null;
        return (int) ($row->total ?? 0) > 0;
    }

    public function saveSemana(?int $id, int $anio, int $numeroSemana, ?string $nombreSemana, string $fechaInicio, ?string $fechaFin, string $estado, ?string $observaciones, int $usuarioCrea): array
    {
        if ($id) {
            DB::update(
                'UPDATE bbf_proyecciones_semanales SET anio = ?, numero_semana = ?, nombre_semana = ?, fecha_inicio = ?, fecha_fin = ?, estado = ?, observaciones = ? WHERE id_proyeccion_semana = ?',
                [$anio, $numeroSemana, $nombreSemana, $fechaInicio, $fechaFin, $estado, $observaciones, $id]
            );
            return ['id_proyeccion_semana' => $id, 'anio' => $anio, 'numero_semana' => $numeroSemana, 'estado' => $estado];
        }

        $insertId = DB::insert(
            'INSERT INTO bbf_proyecciones_semanales (anio, numero_semana, nombre_semana, fecha_inicio, fecha_fin, estado, observaciones, id_usuario_crea)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [$anio, $numeroSemana, $nombreSemana, $fechaInicio, $fechaFin, $estado, $observaciones, $usuarioCrea]
        );

        return ['id_proyeccion_semana' => (int) $insertId, 'anio' => $anio, 'numero_semana' => $numeroSemana, 'estado' => $estado];
    }

    public function setSemanaEstado(int $id, string $estado): void
    {
        DB::update('UPDATE bbf_proyecciones_semanales SET estado = ? WHERE id_proyeccion_semana = ?', [$estado, $id]);
    }

    /* ----------------------------------------------------------------
     * Muestras
     * ---------------------------------------------------------------- */

    public function muestrasBySemanaYBloque(int $idProyeccionSemana, int $idBloque): array
    {
        return DB::select(
            'SELECT id_muestra, id_proyeccion_semana, id_bloque, numero_espacio, valor, created_at, updated_at
             FROM bbf_proyeccion_muestras
             WHERE id_proyeccion_semana = ? AND id_bloque = ?
             ORDER BY numero_espacio ASC',
            [$idProyeccionSemana, $idBloque]
        );
    }

    public function saveMuestra(int $idProyeccionSemana, int $idBloque, int $numeroEspacio, int $valor): array
    {
        $existing = DB::select(
            'SELECT id_muestra FROM bbf_proyeccion_muestras WHERE id_proyeccion_semana = ? AND id_bloque = ? AND numero_espacio = ? LIMIT 1',
            [$idProyeccionSemana, $idBloque, $numeroEspacio]
        );

        if ($existing) {
            DB::update(
                'UPDATE bbf_proyeccion_muestras SET valor = ? WHERE id_proyeccion_semana = ? AND id_bloque = ? AND numero_espacio = ?',
                [$valor, $idProyeccionSemana, $idBloque, $numeroEspacio]
            );
            return ['id_muestra' => (int) $existing[0]->id_muestra, 'numero_espacio' => $numeroEspacio, 'valor' => $valor];
        }

        $insertId = DB::insert(
            'INSERT INTO bbf_proyeccion_muestras (id_proyeccion_semana, id_bloque, numero_espacio, valor) VALUES (?, ?, ?, ?)',
            [$idProyeccionSemana, $idBloque, $numeroEspacio, $valor]
        );

        return ['id_muestra' => (int) $insertId, 'numero_espacio' => $numeroEspacio, 'valor' => $valor];
    }

    public function inicializarMuestrasSemana(int $idProyeccionSemana): int
    {
        $bloques = DB::select('SELECT id_bloque FROM bbf_proyeccion_bloques WHERE activo = 1 ORDER BY nombre ASC');
        $insertados = 0;

        foreach ($bloques as $bloque) {
            for ($espacio = 1; $espacio <= 8; $espacio++) {
                $yaExiste = DB::select(
                    'SELECT id_muestra FROM bbf_proyeccion_muestras WHERE id_proyeccion_semana = ? AND id_bloque = ? AND numero_espacio = ? LIMIT 1',
                    [$idProyeccionSemana, (int) $bloque->id_bloque, $espacio]
                );

                if (empty($yaExiste)) {
                    DB::insert(
                        'INSERT INTO bbf_proyeccion_muestras (id_proyeccion_semana, id_bloque, numero_espacio, valor) VALUES (?, ?, ?, 0)',
                        [$idProyeccionSemana, (int) $bloque->id_bloque, $espacio]
                    );
                    $insertados++;
                }
            }
        }

        return $insertados;
    }

    /* ----------------------------------------------------------------
     * Proyección calculada (FR-6, FR-7, FR-9, FR-10)
     * ---------------------------------------------------------------- */

    public function proyeccionCalculada(int $idProyeccionSemana): array
    {
        $semana = $this->semanaById($idProyeccionSemana);
        if (! $semana) {
            throw new \App\Exceptions\ApiException('Semana de proyección no encontrada.', 404);
        }

        $bloques = $this->bloquesList(true);

        $detalle = [];
        $totalSemanal = 0.0;
        $totalesPorVariedad = [];
        $totalesPorColor = [];

        foreach ($bloques as $bloque) {
            $idBloque = (int) $bloque->id_bloque;
            $muestras = $this->muestrasBySemanaYBloque($idProyeccionSemana, $idBloque);

            // Garantizar 8 espacios; los faltantes se asumen como 0
            $valores = array_fill(1, 8, 0);
            foreach ($muestras as $m) {
                $valores[(int) $m->numero_espacio] = (int) $m->valor;
            }

            $suma = array_sum($valores);
            $promedio = $suma / 8;
            $numeroRealCamas = (int) ($bloque->numero_real_camas ?? 0);
            $proyeccionBloque = $promedio * $numeroRealCamas;

            $totalSemanal += $proyeccionBloque;

            $variedad = (string) ($bloque->variedad ?? '');
            $color = (string) ($bloque->color ?? '');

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
                'nombre_bloque' => (string) ($bloque->nombre ?? ''),
                'id_variedad' => (int) ($bloque->id_variedad ?? 0),
                'variedad' => $variedad,
                'color' => $color,
                'numero_real_camas' => $numeroRealCamas,
                'muestras' => array_values($valores),
                'promedio_muestra' => round($promedio, 4),
                'proyeccion_bloque' => round($proyeccionBloque, 4),
            ];
        }

        usort($detalle, static fn (array $a, array $b) => strcmp($a['nombre_bloque'], $b['nombre_bloque']));

        $totalRojo = (float) ($totalesPorColor['Rojo'] ?? $totalesPorColor['rojo'] ?? $totalesPorColor['ROJO'] ?? 0.0);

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
    }
}
