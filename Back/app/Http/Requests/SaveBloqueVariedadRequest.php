<?php

namespace App\Http\Requests;

class SaveBloqueVariedadRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'id_variedad' => ['required', 'integer', 'exists:bbf_proyeccion_variedades,id_variedad'],
            'numero_real_camas' => ['required', 'integer', 'min:0'],
            'activo' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'id_variedad.required' => 'La variedad es obligatoria.',
            'id_variedad.exists' => 'La variedad seleccionada no existe.',
            'numero_real_camas.required' => 'El número real de camas es obligatorio.',
            'numero_real_camas.min' => 'El número real de camas no puede ser negativo.',
        ];
    }
}
