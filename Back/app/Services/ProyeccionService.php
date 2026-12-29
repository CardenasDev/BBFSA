<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Repositories\ProyeccionRepository;

class ProyeccionService
{
    public function __construct(private readonly ProyeccionRepository $repo) {}

    /* ----------------------------------------------------------------
     * Variedades
     * ---------------------------------------------------------------- */

    public function variedades(bool $includeInactive = false): array
    {
        return array_map(static fn (array $r): array => [
            'id_variedad' => (int) ($r['id_variedad'] ?? 0),
            'nombre' => (string) ($r['nombre'] ?? ''),
            'color' => (string) ($r['color'] ?? ''),
            'codigo_hex' => $r['codigo_hex'] ?? null,
            'activo' => (bool) ($r['activo'] ?? false),
        ], $this->repo->variedadesList($includeInactive));
    }

    public function saveVariedad(array $data, ?int $userId, array $context): array
    {
        $id = $data['id_variedad'] ?? null;
        $nombre = trim((string) ($data['nombre'] ?? ''));
        $color = trim((string) ($data['color'] ?? ''));
        $codigoHex = $data['codigo_hex'] ?? null;
        $activo = (bool) ($data['activo'] ?? true);

        if ($nombre === '') {
            throw new ApiException('El nombre de la variedad es obligatorio.', 422);
        }
        if ($color === '') {
            throw new ApiException('El color de la variedad es obligatorio.', 422);
        }

        $result = $this->repo->saveVariedad($id, $nombre, $color, $codigoHex, $activo);

        $savedId = (int) ($result['id_variedad'] ?? $id ?? 0);
        $action = $id ? 'ACTUALIZAR' : 'CREAR';
        $this->auditIfNeeded($userId, $action, 'VARIEDAD', $savedId, $data, $result, $context);

        return $result;
    }

    public function setVariedadEstado(int $id, bool $activo): void
    {
        $this->repo->setVariedadActivo($id, $activo);
    }

    /* ----------------------------------------------------------------
     * Bloques
     * ---------------------------------------------------------------- */

    public function bloques(bool $includeInactive = false): array
    {
        $variedadesActivas = array_fill_keys(
            array_map(
                static fn (array $variedad): int => (int) ($variedad['id_variedad'] ?? 0),
                $this->repo->variedadesList(false),
            ),
            true,
        );
        $bloques = [];

        foreach ($this->repo->bloquesList($includeInactive) as $bloque) {
            $idBloque = (int) ($bloque['id_bloque'] ?? 0);
            $asignaciones = $this->repo->bloqueVariedadesList($idBloque);
            $incluidas = 0;

            foreach ($asignaciones as $asignacion) {
                $idVariedad = (int) ($asignacion['id_variedad'] ?? 0);
                if (
                    ! $includeInactive
                    && (! (bool) ($asignacion['activo'] ?? false) || ! isset($variedadesActivas[$idVariedad]))
                ) {
                    continue;
                }

                $bloques[] = [
                    'id_bloque' => $idBloque,
                    'id_bloque_variedad' => (int) ($asignacion['id_bloque_variedad'] ?? 0),
                    'nombre' => (string) ($bloque['nombre'] ?? ''),
                    'id_variedad' => $idVariedad,
                    'variedad' => (string) ($asignacion['variedad'] ?? ''),
                    'color' => (string) ($asignacion['color'] ?? ''),
                    'numero_real_camas' => (int) ($asignacion['numero_real_camas'] ?? 0),
                    'activo' => (bool) ($bloque['activo'] ?? false),
                ];
                $incluidas++;
            }

            if ($incluidas === 0) {
                $bloques[] = [
                    'id_bloque' => $idBloque,
                    'id_bloque_variedad' => null,
                    'nombre' => (string) ($bloque['nombre'] ?? ''),
                    'id_variedad' => 0,
                    'variedad' => '',
                    'color' => '',
                    'numero_real_camas' => 0,
                    'activo' => (bool) ($bloque['activo'] ?? false),
                ];
            }
        }

        return $bloques;
    }

    public function saveBloque(array $data, ?int $userId, array $context): array
    {
        $id = $data['id_bloque'] ?? null;
        $nombre = trim((string) ($data['nombre'] ?? ''));
        $idVariedad = (int) ($data['id_variedad'] ?? 0);
        $numeroRealCamas = (int) ($data['numero_real_camas'] ?? 0);
        $activo = (bool) ($data['activo'] ?? true);

        if ($nombre === '') {
            throw new ApiException('El nombre del bloque es obligatorio.', 422);
        }
        if ($idVariedad <= 0) {
            throw new ApiException('La variedad es obligatoria.', 422);
        }
        if ($numeroRealCamas < 0) {
            throw new ApiException('El número real de camas no puede ser negativo.', 422);
        }

        $result = $this->repo->saveBloque($id, $nombre, $activo);
        $savedId = (int) ($result['id_bloque'] ?? $id ?? 0);
        if ($savedId <= 0) {
            throw new ApiException('No se pudo identificar el bloque guardado.', 500);
        }

        $asignacionId = null;
        foreach ($this->repo->bloqueVariedadesList($savedId) as $asignacion) {
            if ((int) ($asignacion['id_variedad'] ?? 0) === $idVariedad) {
                $asignacionId = (int) ($asignacion['id_bloque_variedad'] ?? 0) ?: null;
                break;
            }
        }
        $asignacion = $this->repo->saveBloqueVariedad(
            $asignacionId,
            $savedId,
            $idVariedad,
            $numeroRealCamas,
            true,
        );
        $result['id_bloque_variedad'] = $asignacion['id_bloque_variedad'] ?? $asignacionId;

        $action = $id ? 'ACTUALIZAR' : 'CREAR';
        $this->auditIfNeeded($userId, $action, 'BLOQUE', $savedId, $data, $result, $context);

        return $result;
    }

    public function bloqueVariedades(int $idBloque): array
    {
        $exists = false;
        foreach ($this->repo->bloquesList(true) as $bloque) {
            if ((int) ($bloque['id_bloque'] ?? 0) === $idBloque) {
                $exists = true;
                break;
            }
        }
        if (! $exists) {
            throw new ApiException('Bloque no encontrado.', 404);
        }

        return array_map(static fn (array $r): array => [
            'id_bloque_variedad' => (int) ($r['id_bloque_variedad'] ?? 0),
            'id_bloque' => (int) ($r['id_bloque'] ?? 0),
            'id_variedad' => (int) ($r['id_variedad'] ?? 0),
            'variedad' => (string) ($r['variedad'] ?? ''),
            'color' => (string) ($r['color'] ?? ''),
            'numero_real_camas' => (int) ($r['numero_real_camas'] ?? 0),
            'activo' => (bool) ($r['activo'] ?? false),
        ], $this->repo->bloqueVariedadesList($idBloque));
    }

    public function saveBloqueVariedad(array $data, int $idBloque, ?int $idBloqueVariedad, ?int $userId, array $context): array
    {
        $idVariedad = (int) ($data['id_variedad'] ?? 0);
        $numeroRealCamas = (int) ($data['numero_real_camas'] ?? 0);
        $activo = (bool) ($data['activo'] ?? true);
        if ($idVariedad <= 0 || $numeroRealCamas < 0) {
            throw new ApiException('La variedad y un número de camas no negativo son obligatorios.', 422);
        }

        if ($idBloqueVariedad !== null) {
            $belongsToBlock = false;
            foreach ($this->repo->bloqueVariedadesList($idBloque) as $asignacion) {
                if ((int) ($asignacion['id_bloque_variedad'] ?? 0) === $idBloqueVariedad) {
                    $belongsToBlock = true;
                    break;
                }
            }
            if (! $belongsToBlock) {
                throw new ApiException('La variedad no pertenece al bloque indicado.', 404);
            }
        }

        $result = $this->repo->saveBloqueVariedad(
            $idBloqueVariedad,
            $idBloque,
            $idVariedad,
            $numeroRealCamas,
            $activo,
        );
        $this->auditIfNeeded(
            $userId,
            $idBloqueVariedad ? 'ACTUALIZAR' : 'CREAR',
            'BLOQUE_VARIEDAD',
            (int) ($result['id_bloque_variedad'] ?? $idBloqueVariedad ?? 0),
            $data,
            $result,
            $context,
        );

        return $result;
    }

    public function deleteBloqueVariedad(int $idBloque, int $idBloqueVariedad, ?int $userId, array $context): void
    {
        $belongsToBlock = false;
        foreach ($this->repo->bloqueVariedadesList($idBloque) as $asignacion) {
            if ((int) ($asignacion['id_bloque_variedad'] ?? 0) === $idBloqueVariedad) {
                $belongsToBlock = true;
                break;
            }
        }
        if (! $belongsToBlock) {
            throw new ApiException('La variedad no pertenece al bloque indicado.', 404);
        }

        $this->repo->deleteBloqueVariedad($idBloqueVariedad);
        $this->auditIfNeeded($userId, 'ELIMINAR', 'BLOQUE_VARIEDAD', $idBloqueVariedad, null, null, $context);
    }

    public function setBloqueEstado(int $id, bool $activo): void
    {
        $this->repo->setBloqueActivo($id, $activo);
    }

    /* ----------------------------------------------------------------
     * Semanas
     * ---------------------------------------------------------------- */

    public function semanas(): array
    {
        return array_map(static fn (array $r): array => [
            'id_proyeccion_semana' => (int) ($r['id_proyeccion_semana'] ?? 0),
            'anio' => (int) ($r['anio'] ?? 0),
            'numero_semana' => (int) ($r['numero_semana'] ?? 0),
            'nombre_semana' => $r['nombre_semana'] ?? null,
            'fecha_inicio' => $r['fecha_inicio'] ?? null,
            'fecha_fin' => $r['fecha_fin'] ?? null,
            'estado' => $r['estado'] ?? null,
            'observaciones' => $r['observaciones'] ?? null,
            'id_usuario_crea' => (int) ($r['id_usuario_crea'] ?? 0),
        ], $this->repo->semanasList());
    }

    public function semanaById(int $id): ?array
    {
        $row = $this->repo->semanaById($id);
        if (! $row) {
            return null;
        }

        return [
            'id_proyeccion_semana' => (int) ($row['id_proyeccion_semana'] ?? 0),
            'anio' => (int) ($row['anio'] ?? 0),
            'numero_semana' => (int) ($row['numero_semana'] ?? 0),
            'nombre_semana' => $row['nombre_semana'] ?? null,
            'fecha_inicio' => $row['fecha_inicio'] ?? null,
            'fecha_fin' => $row['fecha_fin'] ?? null,
            'estado' => $row['estado'] ?? null,
            'observaciones' => $row['observaciones'] ?? null,
            'id_usuario_crea' => (int) ($row['id_usuario_crea'] ?? 0),
        ];
    }

    public function muestrasBySemanaYBloque(int $idProyeccionSemana, int $idBloque): array
    {
        return array_map(static fn (array $r): array => [
            'id_muestra' => (int) ($r['id_muestra'] ?? 0),
            'id_proyeccion_semana' => (int) ($r['id_proyeccion_semana'] ?? 0),
            'id_bloque' => (int) ($r['id_bloque'] ?? 0),
            'numero_espacio' => (int) ($r['numero_espacio'] ?? 0),
            'valor' => (int) ($r['valor'] ?? 0),
        ], $this->repo->muestrasBySemanaYBloque($idProyeccionSemana, $idBloque));
    }

    public function saveSemana(array $data, ?int $userId, array $context): array
    {
        $id = $data['id_proyeccion_semana'] ?? null;
        $anio = (int) ($data['anio'] ?? 0);
        $numeroSemana = (int) ($data['numero_semana'] ?? 0);
        $nombreSemana = $data['nombre_semana'] ?? null;
        $fechaInicio = $data['fecha_inicio'] ?? null;
        $fechaFin = $data['fecha_fin'] ?? null;
        $estado = $data['estado'] ?? 'BORRADOR';
        $observaciones = $data['observaciones'] ?? null;

        if ($anio <= 0 || $numeroSemana <= 0) {
            throw new ApiException('El año y el número de semana son obligatorios.', 422);
        }
        if (!$fechaInicio) {
            throw new ApiException('La fecha de inicio es obligatoria.', 422);
        }

        if ($this->repo->semanaExists($anio, $numeroSemana, $id)) {
            throw new ApiException('Ya existe una proyección para esa semana/año.', 422);
        }

        $result = $this->repo->saveSemana(
            $id, $anio, $numeroSemana, $nombreSemana, $fechaInicio, $fechaFin,
            $estado, $observaciones, $userId ?? 0
        );

        $savedId = (int) ($result['id_proyeccion_semana'] ?? $id ?? 0);
        $action = $id ? 'ACTUALIZAR' : 'CREAR';
        $this->auditIfNeeded($userId, $action, 'SEMANA_PROYECCION', $savedId, $data, $result, $context);

        return $result;
    }

    public function iniciarMuestrasSemana(int $idProyeccionSemana, ?int $userId, array $context): int
    {
        $semana = $this->repo->semanaById($idProyeccionSemana);
        if (! $semana) {
            throw new ApiException('Semana de proyección no encontrada.', 404);
        }

        $insertados = $this->repo->inicializarMuestrasSemana($idProyeccionSemana);

        $this->auditIfNeeded($userId, 'INICIALIZAR_MUESTRAS', 'SEMANA_PROYECCION', $idProyeccionSemana, ['muestras_creadas' => $insertados], ['insertados' => $insertados], $context);

        return $insertados;
    }

    public function setSemanaEstado(int $id, string $estado): void
    {
        $this->repo->setSemanaEstado($id, $estado);
    }

    /* ----------------------------------------------------------------
     * Muestras
     * ---------------------------------------------------------------- */

    public function saveMuestra(array $data, ?int $userId, array $context): array
    {
        $idProyeccionSemana = (int) ($data['id_proyeccion_semana'] ?? 0);
        $idBloque = (int) ($data['id_bloque'] ?? 0);
        $numeroEspacio = (int) ($data['numero_espacio'] ?? 0);
        $valor = (int) ($data['valor'] ?? 0);

        if ($idProyeccionSemana <= 0 || $idBloque <= 0) {
            throw new ApiException('La semana y el bloque son obligatorios.', 422);
        }
        if ($numeroEspacio < 1 || $numeroEspacio > 8) {
            throw new ApiException('El espacio debe estar entre 1 y 8.', 422);
        }
        if ($valor < 0) {
            throw new ApiException('El valor no puede ser negativo.', 422);
        }

        return $this->repo->saveMuestra($idProyeccionSemana, $idBloque, $numeroEspacio, $valor);
    }

    /* ----------------------------------------------------------------
     * Proyección calculada
     * ---------------------------------------------------------------- */

    public function proyeccionCalculada(int $idProyeccionSemana): array
    {
        return $this->repo->proyeccionCalculada($idProyeccionSemana);
    }

    /* ----------------------------------------------------------------
     * Auditoría (opcional, sin fallar si no hay AuditService inyectado)
     * ---------------------------------------------------------------- */

    private function auditIfNeeded(?int $userId, string $action, string $entity, ?int $entityId, mixed $before, mixed $after, array $context): void
    {
        // Se deja preparado para inyectar AuditService cuando se necesite auditoría completa.
        // Por ahora no registra para evitar dependencia no resuelta en el contenedor.
    }
}
