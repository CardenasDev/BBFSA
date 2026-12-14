<?php

namespace App\Http\Requests;

class PreviewCleanupFileRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'ruta' => ['required', 'string', 'max:1000'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['ruta' => $this->query('ruta')]);
    }
}
