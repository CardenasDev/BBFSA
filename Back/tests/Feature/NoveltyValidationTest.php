<?php

namespace Tests\Feature;

use App\Http\Middleware\EnsurePermission;
use App\Http\Middleware\JwtAuthenticate;
use App\Services\NoveltyService;
use Mockery;
use Tests\TestCase;

class NoveltyValidationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware([JwtAuthenticate::class, EnsurePermission::class]);
    }

    public function test_disability_rejects_inverted_dates(): void
    {
        $this->postJson('/api/novelties/disabilities',['employee_id'=>1,'start_date'=>'2026-08-22','end_date'=>'2026-08-21','origin'=>'ENFERMEDAD_GENERAL'])->assertStatus(422)->assertJsonValidationErrors(['end_date']);
    }

    public function test_extension_requires_source_disability(): void
    {
        $this->postJson('/api/novelties/disabilities',['employee_id'=>1,'start_date'=>'2026-08-21','end_date'=>'2026-08-22','origin'=>'ENFERMEDAD_GENERAL','is_extension'=>true])->assertStatus(422)->assertJsonValidationErrors(['source_disability_id']);
    }

    public function test_evidence_requires_exactly_one_origin(): void
    {
        $this->postJson('/api/novelties/1/evidence',['evidence_type'=>'SOPORTE','file_name'=>'Incapacidad'])->assertStatus(422)->assertJsonValidationErrors(['file_origin']);
    }

    public function test_general_novelty_rejects_invalid_client_uuid(): void
    {
        $this->postJson('/api/novelties',['employee_id'=>1,'type'=>'PERMISO','start_date'=>'2026-08-21','client_uuid'=>'not-a-uuid'])->assertStatus(422)->assertJsonValidationErrors(['client_uuid']);
    }

    public function test_disability_rejects_invalid_client_uuid(): void
    {
        $this->postJson('/api/novelties/disabilities',['employee_id'=>1,'start_date'=>'2026-08-21','end_date'=>'2026-08-22','origin'=>'ENFERMEDAD_GENERAL','client_uuid'=>'not-a-uuid'])->assertStatus(422)->assertJsonValidationErrors(['client_uuid']);
    }

    public function test_general_novelty_rejects_too_long_device_id_and_invalid_captured_at(): void
    {
        $this->postJson('/api/novelties',['employee_id'=>1,'type'=>'PERMISO','start_date'=>'2026-08-21','captured_at'=>'not-a-date','device_id'=>str_repeat('a',65)])->assertStatus(422)->assertJsonValidationErrors(['captured_at','device_id']);
    }

    public function test_disability_rejects_too_long_device_id_and_invalid_captured_at(): void
    {
        $this->postJson('/api/novelties/disabilities',['employee_id'=>1,'start_date'=>'2026-08-21','end_date'=>'2026-08-23','origin'=>'ENFERMEDAD_GENERAL','captured_at'=>'not-a-date','device_id'=>str_repeat('a',65)])->assertStatus(422)->assertJsonValidationErrors(['captured_at','device_id']);
    }

    public function test_general_novelty_accepts_valid_sync_fields(): void
    {
        $this->mock(NoveltyService::class, static function ($mock): void {
            $mock->shouldReceive('create')->once()
                ->with(Mockery::on(fn (array $d): bool => ($d['client_uuid'] ?? null)==='0f8fad5b-d9cb-469f-a165-70867728950e' && ($d['device_id'] ?? null)==='device-01' && ($d['captured_at'] ?? null)==='2026-08-21T10:00:00-05:00'), Mockery::any(), Mockery::any())
                ->andReturn(['id_novedad'=>8]);
        });

        $this->postJson('/api/novelties',['employee_id'=>1,'type'=>'PERMISO','start_date'=>'2026-08-21','client_uuid'=>'0f8fad5b-d9cb-469f-a165-70867728950e','captured_at'=>'2026-08-21T10:00:00-05:00','device_id'=>'device-01'])
            ->assertStatus(201)->assertJsonPath('data.id_novedad',8);
    }

    public function test_disability_accepts_valid_sync_fields(): void
    {
        $this->mock(NoveltyService::class, static function ($mock): void {
            $mock->shouldReceive('createDisability')->once()
                ->with(Mockery::on(fn (array $d): bool => ($d['client_uuid'] ?? null)==='0f8fad5b-d9cb-469f-a165-70867728950e' && ($d['device_id'] ?? null)==='device-01' && ($d['captured_at'] ?? null)==='2026-08-21T10:00:00-05:00'), Mockery::any(), Mockery::any())
                ->andReturn(['id_novedad'=>9,'id_incapacidad'=>4,'numero_dias'=>3]);
        });

        $this->postJson('/api/novelties/disabilities',['employee_id'=>1,'start_date'=>'2026-08-21','end_date'=>'2026-08-23','origin'=>'ENFERMEDAD_GENERAL','client_uuid'=>'0f8fad5b-d9cb-469f-a165-70867728950e','captured_at'=>'2026-08-21T10:00:00-05:00','device_id'=>'device-01'])
            ->assertStatus(201)->assertJsonPath('data.id_novedad',9)->assertJsonPath('data.id_incapacidad',4);
    }
}
