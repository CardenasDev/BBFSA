<?php

namespace App\Http\Requests;

class DeleteCleanupFilesRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'rutas' => ['required', 'array', 'min:1', 'max:200'],
            'rutas.*' => ['required', 'string', 'max:1000'],
            'confirmar' => ['required', 'accepted'],
        ];
    }
}
