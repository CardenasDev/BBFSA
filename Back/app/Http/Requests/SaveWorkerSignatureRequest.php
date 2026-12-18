<?php

namespace App\Http\Requests;

class SaveWorkerSignatureRequest extends ApiRequest
{
    public function rules(): array
    {
        return [
            'firma' => [
                'required',
                'string',
                'max:2700000',
                'regex:/^data:image\/png;base64,[A-Za-z0-9+\/]+={0,2}$/',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'firma.required' => 'Debe dibujar la firma del trabajador.',
            'firma.string' => 'La firma debe ser una imagen PNG en formato data URL.',
            'firma.max' => 'La firma dibujada es demasiado grande.',
            'firma.regex' => 'La firma debe ser una imagen PNG en formato data URL.',
        ];
    }
}
