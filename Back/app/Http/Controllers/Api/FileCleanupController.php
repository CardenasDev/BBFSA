<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\DeleteCleanupFilesRequest;
use App\Http\Requests\ListCleanupFilesRequest;
use App\Http\Requests\PreviewCleanupFileRequest;
use App\Services\FileCleanupService;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

#[Group('Parameters', 'Limpieza de archivos del storage.', weight: 11)]
class FileCleanupController extends ApiController
{
    public function __construct(private readonly FileCleanupService $service) {}

    public function index(ListCleanupFilesRequest $request): JsonResponse
    {
        return $this->success($this->service->list($request->validated()));
    }

    public function preview(PreviewCleanupFileRequest $request): BinaryFileResponse
    {
        $file = $this->service->preview((string) $request->validated('ruta'));

        return response()->download($file['path'], $file['name'], array_filter([
            'Content-Type' => $file['mime_type'],
        ]), 'inline');
    }

    public function delete(DeleteCleanupFilesRequest $request): JsonResponse
    {
        $data = $request->validated();

        return $this->success(
            $this->service->delete($data['rutas'], $this->actorId($request), $this->context($request)),
            'Archivos eliminados correctamente.',
        );
    }
}
