<?php

namespace App\Http\Requests;

use Illuminate\Validation\Rule;

class SaveVariedadRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'id_variedad' => ['nullable', 'integer', 'min:1'],
            'nombre' => [
                'required',
                'string',
                'max:150',
                Rule::unique('bbf_proyeccion_variedades', 'nombre')
                    ->ignore($this->route('id') ?? $this->input('id_variedad'), 'id_variedad'),
            ],
            'color' => ['required', 'string', 'max:50'],
            'codigo_hex' => ['nullable', 'string', 'size:7', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'activo' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'nombre.required' => 'El nombre de la variedad es obligatorio.',
            'color.required' => 'El color de la variedad es obligatorio.',
            'codigo_hex.regex' => 'El código hexadecimal debe tener el formato #RRGGBB.',
        ];
    }
}
