<?php

namespace App\Http\Requests;

use Illuminate\Validation\Rule;

class SaveMuestraRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'id_proyeccion_semana' => ['required', 'integer', 'exists:bbf_proyecciones_semanales,id_proyeccion_semana'],
            'id_bloque' => ['required', 'integer', 'exists:bbf_proyeccion_bloques,id_bloque'],
            'numero_espacio' => ['required', 'integer', 'min:1', 'max:8'],
            'valor' => ['required', 'integer', 'min:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'id_proyeccion_semana.required' => 'La semana de proyección es obligatoria.',
            'id_bloque.required' => 'El bloque es obligatorio.',
            'numero_espacio.required' => 'El número de espacio es obligatorio.',
            'numero_espacio.min' => 'El espacio debe estar entre 1 y 8.',
            'numero_espacio.max' => 'El espacio debe estar entre 1 y 8.',
            'valor.required' => 'El valor de la muestra es obligatorio.',
            'valor.min' => 'El valor de la muestra no puede ser negativo.',
        ];
    }
}
