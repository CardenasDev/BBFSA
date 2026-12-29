<?php

namespace Tests\Unit;

use App\Repositories\ProyeccionRepository;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProyeccionRepositoryTest extends TestCase
{
    public function test_block_and_variety_assignment_use_the_stored_procedure_signatures(): void
    {
        DB::shouldReceive('select')->once()
            ->with('CALL SP_BBF_PROY_BLOQUE_GUARDAR(?,?,?)', [null, 'Bloque A', 1])
            ->andReturn([(object) ['ID_BLOQUE' => 4]]);
        DB::shouldReceive('select')->once()
            ->with('CALL SP_BBF_PROY_BLOQUE_VARIEDAD_GUARDAR(?,?,?,?,?)', [null, 4, 6, 12, 1])
            ->andReturn([(object) ['ID_BLOQUE_VARIEDAD' => 11]]);
        DB::shouldReceive('select')->once()
            ->with('CALL SP_BBF_PROY_BLOQUE_VARIEDAD_GUARDAR(?,?,?,?,?)', [null, 4, 6, 8, 1])
            ->andReturn([(object) ['ID_BLOQUE_VARIEDAD' => 12]]);

        $repository = app(ProyeccionRepository::class);

        $this->assertSame(4, $repository->saveBloque(null, 'Bloque A', true)['id_bloque']);
        $this->assertSame(11, $repository->saveBloqueVariedad(null, 4, 6, 12, true)['id_bloque_variedad']);
        $this->assertSame(12, $repository->saveBloqueVariedad(null, 4, 6, 8, true)['id_bloque_variedad']);
    }

    public function test_calculated_projection_uses_each_block_variety_row_from_the_stored_procedure(): void
    {
        DB::shouldReceive('select')->once()
            ->with('CALL SP_BBF_PROY_SEMANAS_LISTAR()', [])
            ->andReturn([(object) [
                'ID_PROYECCION_SEMANA' => 3,
                'ANIO' => 2026,
                'NUMERO_SEMANA' => 52,
                'NOMBRE_SEMANA' => 'Semana 52',
                'FECHA_INICIO' => '2026-12-21',
                'FECHA_FIN' => '2026-12-27',
                'ESTADO' => 'BORRADOR',
            ]]);
        DB::shouldReceive('select')->once()
            ->with('CALL SP_BBF_PROY_CALCULADA(?)', [3])
            ->andReturn([
                (object) [
                    'ID_BLOQUE' => 4,
                    'NOMBRE_BLOQUE' => 'Bloque A',
                    'ID_BLOQUE_VARIEDAD' => 11,
                    'ID_VARIEDAD' => 6,
                    'VARIEDAD' => 'Freedom',
                    'COLOR' => 'Rojo',
                    'NUMERO_REAL_CAMAS' => 10,
                    'ESPACIOS' => '1,2',
                    'VALORES' => '8,16',
                ],
                (object) [
                    'ID_BLOQUE' => 4,
                    'NOMBRE_BLOQUE' => 'Bloque A',
                    'ID_BLOQUE_VARIEDAD' => 12,
                    'ID_VARIEDAD' => 7,
                    'VARIEDAD' => 'Vendela',
                    'COLOR' => 'Blanco',
                    'NUMERO_REAL_CAMAS' => 20,
                    'ESPACIOS' => '1,2',
                    'VALORES' => '8,16',
                ],
            ]);

        $result = app(ProyeccionRepository::class)->proyeccionCalculada(3);

        $this->assertSame(90.0, $result['total_semanal']);
        $this->assertSame(30.0, $result['total_rojo']);
        $this->assertCount(2, $result['bloques']);
        $this->assertSame([8, 16, 0, 0, 0, 0, 0, 0], $result['bloques'][0]['muestras']);
        $this->assertSame(11, $result['bloques'][0]['id_bloque_variedad']);
        $this->assertSame(30.0, $result['bloques'][0]['proyeccion_bloque']);
        $this->assertSame(60.0, $result['bloques'][1]['proyeccion_bloque']);
    }
}
