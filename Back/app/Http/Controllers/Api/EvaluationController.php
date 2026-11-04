<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\AddEvaluationEmployeeRequest;
use App\Http\Requests\SaveEvaluationScoresRequest;
use App\Http\Requests\StoreEvaluationRequest;
use App\Services\EvaluationService;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

#[Group('Evaluaciones', 'Evaluaciones semanales de labores agrícolas, asignación de empleados y panel gerencial.', weight: 9)]
class EvaluationController extends ApiController
{
    public function __construct(private readonly EvaluationService $evaluation) {}

    /** Listar evaluaciones semanales. */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'anio' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'numero_semana' => ['nullable', 'integer', 'between:1,53'],
            'estado' => ['nullable', 'in:BORRADOR,EN_PROCESO,COMPLETADA,CERRADA'],
        ]);

        return $this->success($this->evaluation->evaluations($filters), 'Evaluaciones consultadas correctamente');
    }

    /** Crear una evaluación semanal. */
    public function store(StoreEvaluationRequest $request): JsonResponse
    {
        return $this->success(
            $this->evaluation->create($request->validated(), $this->actorId($request), $this->context($request)),
            'Evaluación creada correctamente',
            201
        );
    }

    /** Obtener el detalle de una evaluación y sus empleados. */
    public function show(int $id): JsonResponse
    {
        return $this->success($this->evaluation->show($id), 'Evaluación consultada correctamente');
    }

    /** Agregar un empleado individual a la evaluación. */
    public function addEmployee(AddEvaluationEmployeeRequest $request, int $id): JsonResponse
    {
        $data = $request->validated();

        return $this->success(
            $this->evaluation->addEmployee($id, (int) $data['id_empleado'], $data['observaciones'] ?? null, $this->actorId($request), $this->context($request)),
            'Empleado agregado correctamente',
            201
        );
    }

    /** Listar empleados disponibles para agregar a la evaluación con filtros opcionales de Área y Cargo. */
    public function availableEmployees(Request $request, int $id): JsonResponse
    {
        $filters = $request->validate([
            'id_area' => ['nullable', 'integer'],
            'id_cargo' => ['nullable', 'integer'],
        ]);

        $areaId = isset($filters['id_area']) ? (int) $filters['id_area'] : null;
        $cargoId = isset($filters['id_cargo']) ? (int) $filters['id_cargo'] : null;

        return $this->success(
            $this->evaluation->availableEmployees($id, $areaId, $cargoId),
            'Empleados disponibles consultados correctamente'
        );
    }

    /** Agregar todos los empleados activos a la evaluación con filtros opcionales de Área y Cargo. */
    public function addAllActiveEmployees(Request $request, int $id): JsonResponse
    {
        $filters = $request->validate([
            'id_area' => ['nullable', 'integer'],
            'id_cargo' => ['nullable', 'integer'],
        ]);

        $areaId = isset($filters['id_area']) ? (int) $filters['id_area'] : null;
        $cargoId = isset($filters['id_cargo']) ? (int) $filters['id_cargo'] : null;

        return $this->success(
            $this->evaluation->addAllActiveEmployees($id, $areaId, $cargoId, $this->actorId($request), $this->context($request)),
            'Empleados activos procesados correctamente'
        );
    }

    /** Quitar un empleado de la evaluación. */
    public function removeEmployee(Request $request, int $evaluationId, int $employeeId): JsonResponse
    {
        return $this->success(
            $this->evaluation->removeEmployee($evaluationId, $employeeId, $this->actorId($request), $this->context($request)),
            'Empleado retirado correctamente'
        );
    }

    /** Registrar o actualizar calificaciones individuales o en lote. */
    public function saveScores(SaveEvaluationScoresRequest $request, int $id): JsonResponse
    {
        return $this->success(
            $this->evaluation->saveScores($id, $request->validated('calificaciones'), $this->actorId($request), $this->context($request)),
            'Calificaciones registradas correctamente'
        );
    }

    /** Obtener el panel gerencial de labores agrícolas. */
    public function managementPanel(int $id): JsonResponse
    {
        return $this->success($this->evaluation->managementPanel($id), 'Panel gerencial consultado correctamente');
    }

    /** Obtener el catálogo de labores agrícolas parametrizadas. */
    /** Eliminar lógicamente una evaluación semanal. */
    public function destroy(Request $request, int $id): JsonResponse
    {
        return $this->success(
            $this->evaluation->delete($id, $this->actorId($request), $this->context($request)),
            'Evaluación eliminada correctamente'
        );
    }

    /** Obtener el resumen de la última evaluación registrada a la fecha actual para el Dashboard. */
    public function dashboardLatest(): JsonResponse
    {
        return $this->success($this->evaluation->dashboardLatest(), 'Última evaluación consultada correctamente');
    }

    public function labors(Request $request): JsonResponse
    {
        $request->validate(['incluir_inactivas' => ['nullable', 'boolean']]);

        return $this->success(
            $this->evaluation->labors($request->boolean('incluir_inactivas')),
            'Labores consultadas correctamente'
        );
    }
}
