<?php

namespace Tests\Feature;

use App\Repositories\FileCleanupRepository;
use App\Services\AuditService;
use App\Services\JwtService;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class FileCleanupApiTest extends TestCase
{
    private string $testRoot;
    private string $originalPublic;
    private string $originalStorage;

    protected function setUp(): void
    {
        parent::setUp();
        config(['logging.default' => 'null']);

        $this->originalPublic = public_path();
        $this->originalStorage = storage_path();
        $this->testRoot = sys_get_temp_dir().'/bbf-cleanup-'.bin2hex(random_bytes(8));
        File::makeDirectory($this->testRoot.'/public/uploads/novelties', 0755, true);
        File::makeDirectory($this->testRoot.'/storage/app/private/employee-documents/6', 0755, true);

        $this->app->usePublicPath($this->testRoot.'/public');
        $this->app->useStoragePath($this->testRoot.'/storage');

        $this->mock(FileCleanupRepository::class, static function ($mock): void {
            $mock->shouldReceive('referencedPaths')->andReturn([]);
        });
        $this->mock(AuditService::class, static function ($mock): void {
            $mock->shouldReceive('record')->andReturnNull();
        });
    }

    protected function tearDown(): void
    {
        $this->app->usePublicPath($this->originalPublic);
        $this->app->useStoragePath($this->originalStorage);
        (new \Illuminate\Filesystem\Filesystem)->deleteDirectory($this->testRoot);
        parent::tearDown();
    }

    public function test_list_requires_cleanup_permission(): void
    {
        $this->withToken($this->token(['PARAMETROS_VER']))->getJson('/api/parameters/limpieza')->assertForbidden();
    }

    public function test_list_filters_public_files_by_mtime(): void
    {
        $old = 'uploads/novelties/old.pdf';
        $new = 'uploads/novelties/new.pdf';
        File::put(public_path($old), 'old');
        File::put(public_path($new), 'new');
        touch(public_path($old), strtotime('2020-01-01 10:00:00'));
        touch(public_path($new), strtotime('2025-06-15 10:00:00'));

        $response = $this->withToken($this->token(['ARCHIVOS_LIMPIEZA_VER']))
            ->getJson('/api/parameters/limpieza?date_from=2025-01-01')
            ->assertOk()
            ->assertJsonPath('success', true);

        $rutas = array_column($response->json('data'), 'ruta');
        self::assertContains($new, $rutas);
        self::assertNotContains($old, $rutas);
    }

    public function test_list_marks_referenced_files(): void
    {
        $ruta = 'uploads/novelties/referenced.pdf';
        File::put(public_path($ruta), 'referenced');

        $this->mock(FileCleanupRepository::class, static function ($mock): void {
            $mock->shouldReceive('referencedPaths')->andReturn([
                ['tabla' => 'bbf_novedad_evidencias', 'valor' => 'uploads/novelties/referenced.pdf'],
            ]);
        });

        $response = $this->withToken($this->token(['ARCHIVOS_LIMPIEZA_VER']))
            ->getJson('/api/parameters/limpieza')
            ->assertOk();

        $row = collect($response->json('data'))->firstWhere('ruta', $ruta);
        self::assertTrue($row['referenciado']);
        self::assertSame(['bbf_novedad_evidencias'], $row['tablas_referencia']);
    }

    public function test_private_preview_streams_file_inline(): void
    {
        $ruta = 'private://employee-documents/6/soporte.pdf';
        File::put(storage_path('app/private/employee-documents/6/soporte.pdf'), '%PDF-1.4 contenido');

        $response = $this->withToken($this->token(['ARCHIVOS_LIMPIEZA_VER']))
            ->get('/api/parameters/limpieza/preview?ruta='.rawurlencode($ruta))
            ->assertOk();

        self::assertStringContainsString('inline', (string) $response->headers->get('Content-Disposition'));
        self::assertFileExists(storage_path('app/private/employee-documents/6/soporte.pdf'));
    }

    public function test_delete_removes_public_file(): void
    {
        $ruta = 'uploads/novelties/delete-me.pdf';
        File::put(public_path($ruta), 'delete me');

        $this->withToken($this->token(['ARCHIVOS_LIMPIEZA_ELIMINAR']))
            ->postJson('/api/parameters/limpieza/delete', ['rutas' => [$ruta], 'confirmar' => true])
            ->assertOk()
            ->assertJsonPath('data.eliminados', 1);

        self::assertFileDoesNotExist(public_path($ruta));
    }

    public function test_delete_rejects_paths_outside_allowed_roots(): void
    {
        File::put($this->testRoot.'/secret.txt', 'must remain');

        $response = $this->withToken($this->token(['ARCHIVOS_LIMPIEZA_ELIMINAR']))
            ->postJson('/api/parameters/limpieza/delete', ['rutas' => ['../secret.txt'], 'confirmar' => true])
            ->assertOk()
            ->assertJsonPath('data.eliminados', 0);

        self::assertCount(1, $response->json('data.fallidos'));
        self::assertFileExists($this->testRoot.'/secret.txt');
    }

    public function test_delete_requires_confirmation(): void
    {
        $this->withToken($this->token(['ARCHIVOS_LIMPIEZA_ELIMINAR']))
            ->postJson('/api/parameters/limpieza/delete', ['rutas' => ['uploads/novelties/x.pdf']])
            ->assertUnprocessable();
    }

    public function test_delete_requires_elimination_permission(): void
    {
        $this->withToken($this->token(['ARCHIVOS_LIMPIEZA_VER']))
            ->postJson('/api/parameters/limpieza/delete', ['rutas' => ['uploads/novelties/x.pdf'], 'confirmar' => true])
            ->assertForbidden();
    }

    private function token(array $permissions): string
    {
        return app(JwtService::class)->encode(['id_usuario' => 99, 'permisos' => $permissions])['token'];
    }
}
