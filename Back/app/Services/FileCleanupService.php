<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Repositories\FileCleanupRepository;
use Illuminate\Support\Facades\File;

class FileCleanupService
{
    private const PRIVATE_PREFIX = 'private://';

    public function __construct(
        private readonly FileCleanupRepository $repository,
        private readonly AuditService $audit,
    ) {}

    /**
     * @param array{date_from?: ?string, date_to?: ?string, origen?: ?string} $filters
     * @return list<array<string, mixed>>
     */
    public function list(array $filters = []): array
    {
        $references = [];
        foreach ($this->repository->referencedPaths() as $reference) {
            $key = $this->canonicalize($reference['valor']);
            if ($key !== null) {
                $references[$key][$reference['tabla']] = true;
            }
        }

        $origins = ($filters['origen'] ?? null) === null
            ? ['PUBLICO', 'PRIVADO']
            : [$filters['origen']];

        $rows = [];
        foreach ($origins as $origin) {
            foreach ($this->scan($origin) as $file) {
                $date = substr($file['fecha_mtime'], 0, 10);
                if (isset($filters['date_from']) && $date < $filters['date_from']) {
                    continue;
                }
                if (isset($filters['date_to']) && $date > $filters['date_to']) {
                    continue;
                }

                $row = $file;
                $row['tablas_referencia'] = array_keys($references[$file['ruta']] ?? []);
                $row['referenciado'] = $row['tablas_referencia'] !== [];
                $row['preview_url'] = $origin === 'PRIVADO'
                    ? url('/api/parameters/limpieza/preview').'?ruta='.rawurlencode($file['ruta'])
                    : url($file['ruta']);
                unset($row['_path']);
                $rows[] = $row;
            }
        }

        usort($rows, static fn (array $a, array $b): int => strcmp($b['fecha_mtime'], $a['fecha_mtime']));

        return $rows;
    }

    /** @return array{path: string, name: string, mime_type: string} */
    public function preview(string $ruta): array
    {
        $resolved = $this->resolve($ruta);

        return [
            'path' => $resolved['path'],
            'name' => basename($resolved['path']),
            'mime_type' => $this->mimeType($resolved['path']),
        ];
    }

    /**
     * @param list<string> $rutas
     * @return array{eliminados: int, fallidos: list<array{ruta: string, motivo: string}>}
     */
    public function delete(array $rutas, int $actorId, array $context): array
    {
        $eliminados = [];
        $fallidos = [];

        foreach ($rutas as $ruta) {
            try {
                $resolved = $this->resolve((string) $ruta);
                if (! File::isFile($resolved['path'])) {
                    throw new ApiException('El archivo no existe.', 404);
                }
                if (! File::delete($resolved['path']) && File::exists($resolved['path'])) {
                    throw new ApiException('No fue posible eliminar el archivo.', 422);
                }
                $eliminados[] = $ruta;
            } catch (ApiException $e) {
                $fallidos[] = ['ruta' => $ruta, 'motivo' => $e->getMessage()];
            }
        }

        $this->audit->record(
            $actorId,
            'ARCHIVOS',
            'ELIMINAR',
            'ARCHIVO',
            null,
            ['rutas' => $rutas],
            ['eliminados' => $eliminados, 'fallidos' => $fallidos],
            $context,
        );

        return ['eliminados' => count($eliminados), 'fallidos' => $fallidos];
    }

    /** @return list<array<string, mixed>> */
    private function scan(string $origin): array
    {
        $root = $origin === 'PRIVADO' ? storage_path('app/private') : public_path();
        if (! is_dir($root)) {
            return [];
        }

        $files = [];
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($root, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::LEAVES_ONLY,
        );

        foreach ($iterator as $file) {
            if (! $file->isFile()) {
                continue;
            }
            $name = $file->getFilename();
            if (str_starts_with($name, '.')) {
                continue;
            }

            $path = $file->getPathname();
            $relative = str_replace('\\', '/', substr($path, strlen($root) + 1));
            if ($origin === 'PUBLICO' && ! str_starts_with($relative, 'uploads/')) {
                continue;
            }
            if ($relative === '') {
                continue;
            }

            $key = $origin === 'PRIVADO' ? self::PRIVATE_PREFIX.$relative : $relative;
            $files[] = [
                'ruta' => $key,
                'nombre' => $name,
                'origen' => $origin,
                'fecha_mtime' => date('Y-m-d H:i:s', $file->getMTime()),
                'peso_bytes' => $file->getSize(),
                'mime_type' => $this->mimeType($path),
                '_path' => $path,
            ];
        }

        return $files;
    }

    /** Normaliza URL absoluta, ruta con slash inicial y esquema private:// a una clave comparable. */
    private function canonicalize(string $value): ?string
    {
        $value = trim(str_replace('\\', '/', $value));
        if ($value === '') {
            return null;
        }

        if (str_starts_with($value, self::PRIVATE_PREFIX)) {
            $relative = ltrim(substr($value, strlen(self::PRIVATE_PREFIX)), '/');

            return $relative === '' ? null : self::PRIVATE_PREFIX.$relative;
        }

        if (preg_match('~/uploads/[^\s?]#~i', $value, $matches)) {
            return ltrim($matches[0], '/');
        }
        if (preg_match('~(?:^|/)uploads/[^\s?]#~i', $value, $matches)) {
            return ltrim($matches[0], '/');
        }

        return ltrim($value, '/');
    }

    /** @return array{path: string, origen: string, relative: string} */
    private function resolve(string $ruta): array
    {
        $key = $this->canonicalize($ruta);
        if ($key === null) {
            throw new ApiException('La ruta no es válida.', 422);
        }

        $isPrivate = str_starts_with($key, self::PRIVATE_PREFIX);
        $relative = $isPrivate ? substr($key, strlen(self::PRIVATE_PREFIX)) : $key;

        if ($relative === '' || str_starts_with($relative, '/') || str_contains($relative, ':')
            || str_contains($relative, "\0") || in_array('..', explode('/', $relative), true)) {
            throw new ApiException('La ruta no es válida.', 422);
        }
        if ($isPrivate && ! str_starts_with($relative, 'employee-documents/')) {
            throw new ApiException('La ruta no es válida.', 422);
        }
        if (! $isPrivate && ! str_starts_with($relative, 'uploads/')) {
            throw new ApiException('La ruta no es válida.', 422);
        }

        $root = $isPrivate ? storage_path('app/private') : public_path();
        $path = $root.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $relative);

        if (! file_exists($path)) {
            throw new ApiException('El archivo no existe.', 404);
        }

        $rootReal = realpath($root);
        $pathReal = realpath($path);
        if ($rootReal === false || $pathReal === false
            || ! str_starts_with($pathReal, $rootReal.DIRECTORY_SEPARATOR)) {
            throw new ApiException('La ruta no es válida.', 422);
        }

        return ['path' => $path, 'origen' => $isPrivate ? 'PRIVADO' : 'PUBLICO', 'relative' => $relative];
    }

    private function mimeType(string $path): string
    {
        return function_exists('mime_content_type') ? (mime_content_type($path) ?: 'application/octet-stream') : 'application/octet-stream';
    }
}
