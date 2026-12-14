<?php

namespace App\Repositories;

use Illuminate\Support\Facades\DB;

class FileCleanupRepository
{
    /** @var array<string, list<string>> */
    private const REFERENCES = [
        'bbf_aspirante_documentos' => ['ARCHIVO_URL', 'ARCHIVO_RUTA'],
        'bbf_empleado_documentos' => ['ARCHIVO_URL', 'ARCHIVO_RUTA'],
        'bbf_novedad_evidencias' => ['ARCHIVO_URL', 'ARCHIVO_RUTA'],
        'bbf_capacitacion_evidencias' => ['ARCHIVO_URL', 'ARCHIVO_RUTA'],
        'bbf_capacitacion_compromisos' => ['DOCUMENTO_URL', 'DOCUMENTO_RUTA', 'FIRMA_URL'],
        'bbf_empleados' => ['FOTO_URL'],
        'bbf_empleado_contratos' => ['ARCHIVO_CONTRATO_URL'],
        'bbf_contrato_plantillas' => ['ARCHIVO_PLANTILLA_URL', 'ARCHIVO_PLANTILLA_RUTA'],
        'bbf_empleado_examenes_medicos' => ['ARCHIVO_URL'],
        'bbf_dotacion_entregas' => ['FIRMA_URL', 'EVIDENCIA_URL', 'EVIDENCIA_RUTA'],
    ];

    /**
     * Devuelve cada valor de archivo persistido junto a la tabla que lo referencia.
     * La normalización a clave canónica se hace en FileCleanupService.
     *
     * @return list<array{tabla: string, valor: string}>
     */
    public function referencedPaths(): array
    {
        $references = [];

        foreach (self::REFERENCES as $table => $columns) {
            foreach ($columns as $column) {
                foreach (DB::table($table)->pluck($column)->all() as $value) {
                    if (is_string($value) && trim($value) !== '') {
                        $references[] = ['tabla' => $table, 'valor' => trim($value)];
                    }
                }
            }
        }

        return $references;
    }
}
