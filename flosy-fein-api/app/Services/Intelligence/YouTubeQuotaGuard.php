<?php

namespace App\Services\Intelligence;

use App\Models\PlatformConnection;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Cache\ArrayStore;
use Illuminate\Cache\DatabaseStore;
use Illuminate\Cache\MemcachedStore;
use Illuminate\Cache\RedisStore;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class YouTubeQuotaGuard
{
    public const QUOTA_TIMEZONE = 'America/Los_Angeles';

    /**
     * Resolve isolated API credential principal without ever pooling user keys across tenants.
     *
     * @return array{
     *     principal: string,
     *     source_type: 'user_key'|'server_key'|'rss_only',
     *     api_key: ?string,
     *     user_id: int,
     *     connection_id: int
     * }
     */
    public function resolveCredentialScope(PlatformConnection $connection): array
    {
        $user = $connection->user;
        $userKey = $user && !empty($user->youtube_api_key) ? trim((string) $user->youtube_api_key) : '';

        if ($userKey !== '') {
            $hashPrefix = substr(hash('sha256', $userKey), 0, 16);

            return [
                'principal'     => "user:{$connection->user_id}:{$hashPrefix}",
                'source_type'   => 'user_key',
                'api_key'       => $userKey,
                'user_id'       => (int) $connection->user_id,
                'connection_id' => (int) $connection->id,
            ];
        }

        $serverKey = trim((string) config('services.youtube.key', ''));
        if ($serverKey !== '') {
            return [
                'principal'     => 'server:default',
                'source_type'   => 'server_key',
                'api_key'       => $serverKey,
                'user_id'       => (int) $connection->user_id,
                'connection_id' => (int) $connection->id,
            ];
        }

        return [
            'principal'     => "rss:{$connection->user_id}:{$connection->id}",
            'source_type'   => 'rss_only',
            'api_key'       => null,
            'user_id'       => (int) $connection->user_id,
            'connection_id' => (int) $connection->id,
        ];
    }

    /**
     * Current quota date in official YouTube reset timezone (America/Los_Angeles).
     */
    public function currentQuotaDatePt(?CarbonInterface $now = null): string
    {
        $dt = $now ? Carbon::instance($now)->setTimezone(self::QUOTA_TIMEZONE) : Carbon::now(self::QUOTA_TIMEZONE);

        return $dt->toDateString();
    }

    /**
     * Next YouTube daily quota reset instant in UTC, DST-aware (07:00 UTC PDT or 08:00 UTC PST).
     */
    public function nextQuotaResetUtc(?CarbonInterface $now = null): Carbon
    {
        $pt = $now ? Carbon::instance($now)->setTimezone(self::QUOTA_TIMEZONE) : Carbon::now(self::QUOTA_TIMEZONE);

        return $pt->copy()->addDay()->startOfDay()->utc();
    }

    /**
     * Validate runtime cache locking, atomic quota counter support, and queue timeout < retry_after < lock lease hierarchy.
     */
    public function assertSafeRuntimeConfiguration(?string $queueConnectionOverride = null): void
    {
        $this->assertSafeAtomicQuotaStore();

        $store = Cache::getStore();
        if (!$store instanceof LockProvider) {
            throw new RuntimeException('Configured cache store does not implement LockProvider.');
        }

        $jobTimeout = (int) config('intelligence.youtube.job_timeout_seconds', 60);
        $lockLease = (int) config('intelligence.youtube.lock_lease_seconds', 300);

        $queueConn = $queueConnectionOverride ?? (string) config('queue.default', 'database');
        $retryAfter = config("queue.connections.{$queueConn}.retry_after");
        if ($retryAfter === null && $queueConn === 'sync') {
            $retryAfter = config('queue.connections.database.retry_after', 90);
        }
        $retryAfterInt = (int) $retryAfter;

        if ($jobTimeout <= 0 || $retryAfterInt <= 0 || $lockLease <= 0) {
            throw new RuntimeException('Queue/lock timing values must all be positive integers.');
        }

        if (!($jobTimeout < $retryAfterInt && $retryAfterInt < $lockLease)) {
            throw new RuntimeException(
                "Unsafe timing hierarchy: job_timeout ({$jobTimeout}s) < queue retry_after ({$retryAfterInt}s) < lock_lease ({$lockLease}s) violated."
            );
        }
    }

    /**
     * Check whether the given credential principal is cooled down or past daily soft budget.
     *
     * @param  array<string, mixed>  $scope
     */
    public function canSpend(array $scope, int $units = 1, ?PlatformConnection $connection = null, ?CarbonInterface $now = null): bool
    {
        $nowUtc = $now ? Carbon::instance($now)->utc() : Carbon::now('UTC');

        if ($this->isCooldownActive($scope, $connection, $nowUtc)) {
            return false;
        }

        if (($scope['source_type'] ?? '') === 'server_key') {
            $budget = (int) config('intelligence.youtube.server_daily_quota_budget', 8500);
            $spent = $this->getDailySpent($scope['principal'], $nowUtc);
            if (($spent + $units) > $budget) {
                Log::warning('intelligence.quota.budget_reached', [
                    'principal' => $scope['principal'],
                    'spent'     => $spent,
                    'requested' => $units,
                    'budget'    => $budget,
                ]);

                return false;
            }
        }

        return true;
    }

    /**
     * Ensure the active cache driver supports atomic counter increments so shared quota cannot be undercounted.
     */
    public function assertSafeAtomicQuotaStore(): void
    {
        $cacheDefault = (string) config('cache.default');
        if (app()->isProduction() && in_array($cacheDefault, ['array', 'null', ''], true)) {
            throw new RuntimeException("Unsafe cache driver '{$cacheDefault}' in production for distributed intelligence locks.");
        }

        $store = Cache::getStore();
        $isAtomic = $store instanceof DatabaseStore
            || $store instanceof RedisStore
            || $store instanceof MemcachedStore
            || (!app()->isProduction() && $store instanceof ArrayStore);

        if (!$isAtomic) {
            throw new RuntimeException(
                'Configured cache store (' . $store::class . ') cannot guarantee atomic YouTube quota increments.'
            );
        }
    }

    /**
     * Atomically record executed API request units against the credential principal in America/Los_Angeles.
     *
     * @param  array<string, mixed>  $scope
     */
    public function recordSpent(array $scope, int $units, ?CarbonInterface $now = null): int
    {
        if ($units <= 0 || ($scope['source_type'] ?? '') === 'rss_only') {
            return 0;
        }

        $this->assertSafeAtomicQuotaStore();

        $nowUtc = $now ? Carbon::instance($now)->utc() : Carbon::now('UTC');
        $key = $this->dailySpentKey((string) $scope['principal'], $nowUtc);
        $ttlSeconds = max(1, $this->nextQuotaResetUtc($nowUtc)->getTimestamp() - $nowUtc->getTimestamp());

        for ($attempt = 0; $attempt < 3; $attempt++) {
            Cache::add($key, 0, $ttlSeconds);
            $incremented = Cache::increment($key, $units);
            if ($incremented !== false && is_numeric($incremented)) {
                return (int) $incremented;
            }
        }

        throw new RuntimeException("Atomic quota increment failed for key '{$key}'.");
    }

    /**
     * @param  array<string, mixed>  $scope
     */
    public function isCooldownActive(array $scope, ?PlatformConnection $connection = null, ?CarbonInterface $now = null): bool
    {
        $nowUtc = $now ? Carbon::instance($now)->utc() : Carbon::now('UTC');
        $cooldownKey = $this->cooldownKey($scope);

        $cachedUntil = Cache::get($cooldownKey);
        if (is_string($cachedUntil) && Carbon::parse($cachedUntil)->utc()->gt($nowUtc)) {
            return true;
        }

        if (($scope['source_type'] ?? '') === 'user_key' && $connection !== null && $connection->last_quota_blocked_until !== null) {
            if ($connection->last_quota_blocked_until->utc()->gt($nowUtc)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Trigger isolated cooldown until next midnight America/Los_Angeles (does not affect unrelated principals).
     *
     * @param  array<string, mixed>  $scope
     */
    public function tripQuotaCooldown(array $scope, ?PlatformConnection $connection = null, ?CarbonInterface $now = null): Carbon
    {
        $nowUtc = $now ? Carbon::instance($now)->utc() : Carbon::now('UTC');
        $resetAt = $this->nextQuotaResetUtc($nowUtc);
        $ttlSeconds = max(1, $resetAt->getTimestamp() - $nowUtc->getTimestamp());
        $cooldownKey = $this->cooldownKey($scope);

        Cache::put($cooldownKey, $resetAt->toIso8601String(), $ttlSeconds);

        if (($scope['source_type'] ?? '') === 'user_key' && $connection !== null) {
            $connection->update(['last_quota_blocked_until' => $resetAt]);
        }

        Log::warning('intelligence.quota.cooldown', [
            'principal'   => $scope['principal'] ?? null,
            'source_type' => $scope['source_type'] ?? null,
            'reset_at'    => $resetAt->toIso8601String(),
        ]);

        return $resetAt;
    }

    public function getDailySpent(string $principal, ?CarbonInterface $now = null): int
    {
        return (int) Cache::get($this->dailySpentKey($principal, $now), 0);
    }

    private function dailySpentKey(string $principal, ?CarbonInterface $now = null): string
    {
        return 'yt_quota_spent:' . $principal . ':' . $this->currentQuotaDatePt($now);
    }

    /**
     * @param  array<string, mixed>  $scope
     */
    private function cooldownKey(array $scope): string
    {
        if (($scope['source_type'] ?? '') === 'server_key') {
            return 'yt_cooldown:server:default';
        }

        return 'yt_cooldown:' . ($scope['principal'] ?? 'unknown');
    }
}
