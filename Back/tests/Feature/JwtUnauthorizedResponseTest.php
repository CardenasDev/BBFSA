<?php

namespace Tests\Feature;

use Tests\TestCase;

class JwtUnauthorizedResponseTest extends TestCase
{
    public function test_invalid_token_returns_401_json_with_token_expired_code(): void
    {
        $this->withToken('token-invalido')->getJson('/api/catalogs/areas')
            ->assertUnauthorized()
            ->assertExactJson([
                'success' => false,
                'message' => 'Token de acceso inválido o expirado.',
                'errors' => [],
                'code' => 'TOKEN_EXPIRED',
            ]);
    }

    public function test_missing_token_returns_401_json_with_token_required_code(): void
    {
        $this->getJson('/api/catalogs/areas')
            ->assertUnauthorized()
            ->assertExactJson([
                'success' => false,
                'message' => 'Token de acceso requerido.',
                'errors' => [],
                'code' => 'TOKEN_REQUIRED',
            ]);
    }
}
