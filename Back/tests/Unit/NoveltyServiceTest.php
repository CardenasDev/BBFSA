<?php

namespace Tests\Unit;

use App\Repositories\NoveltyRepository;
use App\Services\AuditService;
use App\Services\NoveltyService;
use Mockery;
use Tests\TestCase;

class NoveltyServiceTest extends TestCase
{
    private const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

    public function test_create_offline_registers_offline_origin_in_audit(): void
    {
        $repository = Mockery::mock(NoveltyRepository::class);
        $audit = Mockery::mock(AuditService::class);
        $data = ['employee_id'=>5,'type'=>'PERMISO','start_date'=>'2026-08-21','client_uuid'=>self::UUID,'captured_at'=>'2026-08-21T10:00:00-05:00','device_id'=>'device-01'];
        $repository->shouldReceive('create')->once()->with($data, 99)->andReturn(['id_novedad'=>8]);
        $audit->shouldReceive('record')->once()->with(
            99, 'NOVEDADES', 'NOVEDAD_CREAR', 'NOVEDAD', 8, null,
            Mockery::on(fn ($after): bool => ($after['id_novedad'] ?? null)===8 && ($after['origen_registro'] ?? null)==='MOVIL_OFFLINE' && ($after['client_uuid'] ?? null)===self::UUID && ($after['device_id'] ?? null)==='device-01' && ($after['captured_at'] ?? null)==='2026-08-21T10:00:00-05:00'),
            Mockery::on(fn ($context): bool => ($context['origen_registro'] ?? null)==='MOVIL_OFFLINE' && ($context['client_uuid'] ?? null)===self::UUID && ($context['device_id'] ?? null)==='device-01' && ($context['captured_at'] ?? null)==='2026-08-21T10:00:00-05:00')
        );

        $result = (new NoveltyService($repository, $audit))->create($data, 99, ['ip'=>'127.0.0.1','user_agent'=>'test']);

        self::assertSame(['id_novedad'=>8], $result);
    }

    public function test_create_online_registers_web_origin_in_audit(): void
    {
        $repository = Mockery::mock(NoveltyRepository::class);
        $audit = Mockery::mock(AuditService::class);
        $data = ['employee_id'=>5,'type'=>'PERMISO','start_date'=>'2026-08-21'];
        $repository->shouldReceive('create')->once()->with($data, 99)->andReturn(['id_novedad'=>8]);
        $audit->shouldReceive('record')->once()->with(
            99, 'NOVEDADES', 'NOVEDAD_CREAR', 'NOVEDAD', 8, null,
            Mockery::on(fn ($after): bool => ($after['id_novedad'] ?? null)===8 && ($after['origen_registro'] ?? null)==='WEB' && !array_key_exists('client_uuid', $after) && !array_key_exists('device_id', $after) && !array_key_exists('captured_at', $after)),
            Mockery::on(fn ($context): bool => ($context['origen_registro'] ?? null)==='WEB' && !array_key_exists('client_uuid', $context))
        );

        $result = (new NoveltyService($repository, $audit))->create($data, 99, ['ip'=>'127.0.0.1','user_agent'=>'test']);

        self::assertSame(['id_novedad'=>8], $result);
    }

    public function test_create_disability_offline_registers_offline_origin_in_audit(): void
    {
        $repository = Mockery::mock(NoveltyRepository::class);
        $audit = Mockery::mock(AuditService::class);
        $data = ['employee_id'=>5,'start_date'=>'2026-08-21','end_date'=>'2026-08-23','origin'=>'ENFERMEDAD_GENERAL','client_uuid'=>self::UUID,'captured_at'=>'2026-08-21T10:00:00-05:00','device_id'=>'device-01'];
        $repository->shouldReceive('createDisability')->once()->with($data, 99)->andReturn(['id_novedad'=>9,'id_incapacidad'=>4,'numero_dias'=>3]);
        $audit->shouldReceive('record')->once()->with(
            99, 'NOVEDADES', 'INCAPACIDAD_CREAR', 'NOVEDAD', 9, null,
            Mockery::on(fn ($after): bool => ($after['id_novedad'] ?? null)===9 && ($after['origen_registro'] ?? null)==='MOVIL_OFFLINE' && ($after['client_uuid'] ?? null)===self::UUID && ($after['device_id'] ?? null)==='device-01' && ($after['captured_at'] ?? null)==='2026-08-21T10:00:00-05:00'),
            Mockery::on(fn ($context): bool => ($context['origen_registro'] ?? null)==='MOVIL_OFFLINE' && ($context['client_uuid'] ?? null)===self::UUID && ($context['device_id'] ?? null)==='device-01' && ($context['captured_at'] ?? null)==='2026-08-21T10:00:00-05:00')
        );

        $result = (new NoveltyService($repository, $audit))->createDisability($data, 99, ['ip'=>'127.0.0.1','user_agent'=>'test']);

        self::assertSame(['id_novedad'=>9,'id_incapacidad'=>4,'numero_dias'=>3], $result);
    }

    public function test_create_disability_online_registers_web_origin_in_audit(): void
    {
        $repository = Mockery::mock(NoveltyRepository::class);
        $audit = Mockery::mock(AuditService::class);
        $data = ['employee_id'=>5,'start_date'=>'2026-08-21','end_date'=>'2026-08-23','origin'=>'ENFERMEDAD_GENERAL'];
        $repository->shouldReceive('createDisability')->once()->with($data, 99)->andReturn(['id_novedad'=>9,'id_incapacidad'=>4,'numero_dias'=>3]);
        $audit->shouldReceive('record')->once()->with(
            99, 'NOVEDADES', 'INCAPACIDAD_CREAR', 'NOVEDAD', 9, null,
            Mockery::on(fn ($after): bool => ($after['id_novedad'] ?? null)===9 && ($after['origen_registro'] ?? null)==='WEB' && !array_key_exists('client_uuid', $after) && !array_key_exists('device_id', $after) && !array_key_exists('captured_at', $after)),
            Mockery::on(fn ($context): bool => ($context['origen_registro'] ?? null)==='WEB' && !array_key_exists('client_uuid', $context))
        );

        $result = (new NoveltyService($repository, $audit))->createDisability($data, 99, ['ip'=>'127.0.0.1','user_agent'=>'test']);

        self::assertSame(['id_novedad'=>9,'id_incapacidad'=>4,'numero_dias'=>3], $result);
    }
}
