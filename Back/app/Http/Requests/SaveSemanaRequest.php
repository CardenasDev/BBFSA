<?php

namespace App\Http\Requests;

use Illuminate\Validation\Rule;

class SaveSemanaRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'id_proyeccion_semana' => ['nullable', 'integer', 'min:1'],
            'anio' => ['required', 'integer', 'min:2000', 'max:2100'],
            'numero_semana' => ['required', 'integer', 'min:1', 'max:53'],
            'nombre_semana' => ['nullable', 'string', 'max:100'],
            'fecha_inicio' => ['required', 'date'],
            'fecha_fin' => ['nullable', 'date', 'after_or_equal:fecha_inicio'],
            'estado' => ['nullable', Rule::in(['BORRADOR', 'EN_PROCESO', 'COMPLETADA', 'CERRADA'])],
            'observaciones' => ['nullable', 'string'],
        ];
    }

    public function messages(): array
    {
        return [
            'anio.required' => 'El año es obligatorio.',
            'numero_semana.required' => 'El número de semana es obligatorio.',
            'fecha_inicio.required' => 'La fecha de inicio es obligatoria.',
            'fecha_fin.after_or_equal' => 'La fecha de fin debe ser igual o posterior a la fecha de inicio.',
        ];
    }
}
