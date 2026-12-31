<?php

namespace App\Services\Intelligence;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Shared CSRF OAuth State Manager (Phase 6 & Phase 7).
 * Issues cryptographically random, single-use state tokens bound to user_id & platform.
 */
class OAuthStateManager
{
    public function issueState(int $userId, string $platform): string
    {
        if ($userId <= 0 || trim($platform) === '') {
            throw new InvalidArgumentException('Valid user_id and platform are required to issue OAuth state.');
        }

        $ttl = max(60, (int) config('intelligence.oauth.state_ttl_seconds', 600));
        $token = Str::random(48);

        Cache::put($this->cacheKey($token), [
            'user_id'   => $userId,
            'platform'  => strtolower(trim($platform)),
            'issued_at' => time(),
        ], $ttl);

        return $token;
    }

    /**
     * Atomically consume and validate an OAuth CSRF state token.
     *
     * @return array{user_id: int, platform: string}
     */
    public function consumeState(string $state, string $expectedPlatform): array
    {
        $state = trim($state);
        if ($state === '' || strlen($state) < 20) {
            throw new InvalidArgumentException('Invalid OAuth state token.');
        }

        $payload = Cache::pull($this->cacheKey($state));
        if (!is_array($payload) || empty($payload['user_id']) || empty($payload['platform'])) {
            throw new InvalidArgumentException('Expired or unknown OAuth state token.');
        }

        $expected = strtolower(trim($expectedPlatform));
        if ($payload['platform'] !== $expected) {
            throw new InvalidArgumentException('OAuth state platform mismatch.');
        }

        return [
            'user_id'  => (int) $payload['user_id'],
            'platform' => (string) $payload['platform'],
        ];
    }

    private function cacheKey(string $token): string
    {
        return 'oauth_state:' . hash('sha256', $token);
    }
}
