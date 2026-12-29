<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\SaveBloqueRequest;
use App\Http\Requests\SaveBloqueVariedadRequest;
use App\Http\Requests\SaveMuestraRequest;
use App\Http\Requests\SaveSemanaRequest;
use App\Http\Requests\SaveVariedadRequest;
use App\Services\ProyeccionService;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

#[Group('Proyección Semanal de Rosas', 'Parametrización, captura y consulta de proyecciones semanales de producción de rosas.', weight: 20)]
class ProyeccionController extends ApiController
{
    public function __construct(private readonly ProyeccionService $proyeccion) {}

    /* ----------------------------------------------------------------
     * Variedades (catálogo)
     * ---------------------------------------------------------------- */

    public function variedades(Request $request): JsonResponse
    {
        return $this->success($this->proyeccion->variedades($request->boolean('includeInactive', false)));
    }

    public function storeVariedad(SaveVariedadRequest $request): JsonResponse
    {
        return $this->success(
            $this->proyeccion->saveVariedad($request->validated(), $this->actorId($request), $this->context($request)),
            'Variedad guardada correctamente.',
            201
        );
    }

    public function updateVariedad(SaveVariedadRequest $request, int $id): JsonResponse
    {
        $data = $request->validated();
        $data['id_variedad'] = $id;
        return $this->success(
            $this->proyeccion->saveVariedad($data, $this->actorId($request), $this->context($request)),
            'Variedad actualizada correctamente.'
        );
    }

    public function toggleVariedad(int $id, Request $request): JsonResponse
    {
        $activo = $request->boolean('activo', true);
        $this->proyeccion->setVariedadEstado($id, $activo);
        return $this->success(null, 'Variedad ' . ($activo ? 'activada' : 'inactivada') . ' correctamente.');
    }

    /* ----------------------------------------------------------------
     * Bloques (parametrización)
     * ---------------------------------------------------------------- */

    public function bloques(Request $request): JsonResponse
    {
        return $this->success($this->proyeccion->bloques($request->boolean('includeInactive', false)));
    }

    public function storeBloque(SaveBloqueRequest $request): JsonResponse
    {
        return $this->success(
            $this->proyeccion->saveBloque($request->validated(), $this->actorId($request), $this->context($request)),
            'Bloque guardado correctamente.',
            201
        );
    }

    public function updateBloque(SaveBloqueRequest $request, int $id): JsonResponse
    {
        $data = $request->validated();
        $data['id_bloque'] = $id;
        return $this->success(
            $this->proyeccion->saveBloque($data, $this->actorId($request), $this->context($request)),
            'Bloque actualizado correctamente.'
        );
    }

    public function toggleBloque(int $id, Request $request): JsonResponse
    {
        $activo = $request->boolean('activo', true);
        $this->proyeccion->setBloqueEstado($id, $activo);
        return $this->success(null, 'Bloque ' . ($activo ? 'activado' : 'inactivado') . ' correctamente.');
    }

    public function bloqueVariedades(int $idBloque): JsonResponse
    {
        return $this->success($this->proyeccion->bloqueVariedades($idBloque));
    }

    public function storeBloqueVariedad(SaveBloqueVariedadRequest $request, int $idBloque): JsonResponse
    {
        return $this->success(
            $this->proyeccion->saveBloqueVariedad(
                $request->validated(),
                $idBloque,
                null,
                $this->actorId($request),
                $this->context($request),
            ),
            'Variedad asignada al bloque correctamente.',
            201,
        );
    }

    public function updateBloqueVariedad(SaveBloqueVariedadRequest $request, int $idBloque, int $idBloqueVariedad): JsonResponse
    {
        return $this->success(
            $this->proyeccion->saveBloqueVariedad(
                $request->validated(),
                $idBloque,
                $idBloqueVariedad,
                $this->actorId($request),
                $this->context($request),
            ),
            'Variedad del bloque actualizada correctamente.',
        );
    }

    public function destroyBloqueVariedad(int $idBloque, int $idBloqueVariedad, Request $request): JsonResponse
    {
        $this->proyeccion->deleteBloqueVariedad(
            $idBloque,
            $idBloqueVariedad,
            $this->actorId($request),
            $this->context($request),
        );
        return $this->success(null, 'Variedad eliminada del bloque correctamente.');
    }

    /* ----------------------------------------------------------------
     * Semanas
     * ---------------------------------------------------------------- */

    public function semanas(): JsonResponse
    {
        return $this->success($this->proyeccion->semanas());
    }

    public function showSemana(int $id): JsonResponse
    {
        $semana = $this->proyeccion->semanaById($id);
        if (! $semana) {
            return $this->success(null, 'Semana no encontrada.', 404);
        }
        return $this->success($semana);
    }

    public function storeSemana(SaveSemanaRequest $request): JsonResponse
    {
        return $this->success(
            $this->proyeccion->saveSemana($request->validated(), $this->actorId($request), $this->context($request)),
            'Semana de proyección creada correctamente.',
            201
        );
    }

    public function iniciarMuestras(int $idProyeccionSemana, Request $request): JsonResponse
    {
        $insertados = $this->proyeccion->iniciarMuestrasSemana($idProyeccionSemana, $this->actorId($request), $this->context($request));
        return $this->success(['muestras_inicializadas' => $insertados], 'Muestras inicializadas correctamente.', 201);
    }

    public function cambiarEstadoSemana(int $id, Request $request): JsonResponse
    {
        $estado = $request->input('estado', 'BORRADOR');
        $this->proyeccion->setSemanaEstado($id, $estado);
        return $this->success(null, 'Estado de la semana actualizado correctamente.');
    }

    /* ----------------------------------------------------------------
     * Muestras (captura de valores)
     * ---------------------------------------------------------------- */

    public function storeMuestra(SaveMuestraRequest $request): JsonResponse
    {
        return $this->success(
            $this->proyeccion->saveMuestra($request->validated(), $this->actorId($request), $this->context($request)),
            'Muestra guardada correctamente.',
            201
        );
    }

    public function muestrasSemana(int $idProyeccionSemana, int $idBloque): JsonResponse
    {
        return $this->success($this->proyeccion->muestrasBySemanaYBloque($idProyeccionSemana, $idBloque));
    }

    /* ----------------------------------------------------------------
     * Consulta de proyección calculada (FR-6, FR-7, FR-9, FR-10)
     * ---------------------------------------------------------------- */

    public function proyeccionCalculada(int $idProyeccionSemana): JsonResponse
    {
        return $this->success($this->proyeccion->proyeccionCalculada($idProyeccionSemana));
    }
}
