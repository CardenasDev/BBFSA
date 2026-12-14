<?php

namespace App\Http\Requests;

class ListCleanupFilesRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'date_from' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'date_to' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'origen' => ['sometimes', 'nullable', 'in:PUBLICO,PRIVADO'],
        ];
    }
}
