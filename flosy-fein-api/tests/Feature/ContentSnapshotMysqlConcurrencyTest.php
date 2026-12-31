<?php

namespace Tests\Feature;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\ContentSnapshotRecorder;
use Carbon\Carbon;
use PHPUnit\Framework\Attributes\Group;
use Tests\TestCase;

#[Group('mysql')]
class ContentSnapshotMysqlConcurrencyTest extends TestCase
{
    private string $targetDriver = '';
    private string $targetDatabase = '';

    protected function setUp(): void
    {
        parent::setUp();

        $driver = (string) config('database.default');
        if (!in_array($driver, ['mysql', 'mariadb'], true)) {
            $this->markTestSkipped('MySQL concurrency test requires an isolated MySQL/MariaDB test database.');
        }

        $database = (string) config("database.connections.{$driver}.database", '');
        if ($database === '') {
            $this->fail('MySQL concurrency test aborted: empty database name configured.');
        }

        if (!app()->environment('testing')) {
            $this->fail('MySQL concurrency test aborted: APP_ENV must be testing.');
        }

        // Prevent accidental writes against the normal application .env database.
        $dotEnvPath = base_path('.env');
        if (is_file($dotEnvPath)) {
            $dotEnvContent = (string) file_get_contents($dotEnvPath);
            if (preg_match('/^DB_DATABASE=(.+)$/m', $dotEnvContent, $m)) {
                $dotEnvDb = trim(trim($m[1]), "\"'");
                if ($dotEnvDb !== '' && $database === $dotEnvDb && !str_contains(strtolower($database), 'test')) {
                    $this->fail("MySQL concurrency test aborted: resolved database '{$database}' matches application .env database.");
                }
            }
        }

        $this->targetDriver = $driver;
        $this->targetDatabase = $database;
    }

    public function test_mysql_parallel_workers_preserve_uniqueness_milestones_and_provenance(): void
    {
        $user = User::create([
            'name'     => 'MySQL Concurrency',
            'email'    => 'mysql_conc_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'),
        ]);

        $conn = PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCmysqlconc_' . uniqid(),
            'auth_mode'           => 'oauth',
            'status'              => 'active',
        ]);

        $publishedAt = Carbon::parse('2026-12-01T00:00:00Z');
        $externalId = 'mysql_conc_' . uniqid();

        try {
            $payloads = [
                // Worker 1: 21:15 UTC (offset 9900s), views=1000, likes=50
                [
                    'captured_at' => $publishedAt->copy()->addHours(21)->addMinutes(15)->toIso8601String(),
                    'metrics'     => ['source_mode' => 'youtube_data_v3', 'views' => 1000, 'likes' => 50],
                ],
                // Worker 2: 23:55 UTC (closest offset 300s), views=2500, likes=null
                [
                    'captured_at' => $publishedAt->copy()->addHours(23)->addMinutes(55)->toIso8601String(),
                    'metrics'     => ['source_mode' => 'youtube_data_v3', 'views' => 2500, 'likes' => null],
                ],
                // Worker 3: 21:40 UTC same hour as Worker 1 (same periodic key), stale vs Worker 2
                [
                    'captured_at' => $publishedAt->copy()->addHours(21)->addMinutes(40)->toIso8601String(),
                    'metrics'     => ['source_mode' => 'youtube_data_v3', 'views' => 1200, 'likes' => 999],
                ],
            ];

            $childEnv = $this->buildIsolatedChildEnv();
            $procs = [];

            foreach ($payloads as $idx => $p) {
                $script = sprintf(
                    'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); '
                    . '$resolvedDriver = (string) config("database.default"); '
                    . '$resolvedDb = (string) config("database.connections." . $resolvedDriver . ".database"); '
                    . 'if ($resolvedDriver !== %s || $resolvedDb !== %s) { fwrite(STDERR, "DB mismatch: {$resolvedDriver}:{$resolvedDb}"); exit(2); } '
                    . '$rec = app(%s::class); $user = %s::findOrFail(%d); $conn = %s::findOrFail(%d); '
                    . '$rec->recordObservation($user, %s, %s, %s::parse(%s), $conn, true, true);',
                    var_export($this->targetDriver, true),
                    var_export($this->targetDatabase, true),
                    ContentSnapshotRecorder::class,
                    User::class,
                    $user->id,
                    PlatformConnection::class,
                    $conn->id,
                    var_export([
                        'platform'            => 'youtube',
                        'external_id'         => $externalId,
                        'external_account_id' => $conn->external_account_id,
                        'url'                 => 'https://youtube.com/watch?v=' . $externalId,
                        'title_or_caption'    => 'MySQL Concurrent Test',
                        'published_at'        => $publishedAt->toIso8601String(),
                    ], true),
                    var_export($p['metrics'], true),
                    Carbon::class,
                    var_export($p['captured_at'], true)
                );

                $spec = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
                $proc = proc_open([PHP_BINARY, '-r', $script], $spec, $pipes, base_path(), $childEnv);
                $this->assertIsResource($proc, "Failed to start worker {$idx}");
                fclose($pipes[0]);
                $procs[] = ['proc' => $proc, 'out' => $pipes[1], 'err' => $pipes[2]];
            }

            foreach ($procs as $i => $p) {
                $stdout = stream_get_contents($p['out']);
                $stderr = stream_get_contents($p['err']);
                fclose($p['out']);
                fclose($p['err']);
                $code = proc_close($p['proc']);
                $this->assertSame(0, $code, "Worker {$i} failed: {$stderr} {$stdout}");
            }

            $items = ContentItem::where('user_id', $user->id)
                ->where('platform', 'youtube')
                ->where('external_id', $externalId)
                ->get();
            $this->assertCount(1, $items);

            $item = $items->first();
            $this->assertSame(2500, $item->latest_views);
            $this->assertSame(999, $item->latest_likes);

            $ms24 = ContentMetricSnapshot::where('content_item_id', $item->id)
                ->where('idempotency_key', 'milestone:youtube_data_v3:24h')
                ->firstOrFail();
            $this->assertSame(300, $ms24->target_offset_sec);

            $hour21Periodic = ContentMetricSnapshot::where('content_item_id', $item->id)
                ->where('idempotency_key', 'periodic:youtube_data_v3:' . $publishedAt->copy()->addHours(21)->format('Y-m-d-H'))
                ->count();
            $this->assertSame(1, $hour21Periodic);
        } finally {
            $conn->delete();
            $user->delete();
        }
    }

    /**
     * @return array<string, string>
     */
    private function buildIsolatedChildEnv(): array
    {
        $base = [];
        foreach (['PATH', 'SystemRoot', 'TEMP', 'TMP', 'COMSPEC', 'WINDIR', 'HOME'] as $sysKey) {
            $val = getenv($sysKey);
            if ($val !== false) {
                $base[$sysKey] = $val;
            }
        }

        $driver = $this->targetDriver;
        $connConfig = config("database.connections.{$driver}", []);

        return array_merge($base, [
            'APP_ENV'       => (string) config('app.env', 'testing'),
            'APP_KEY'       => (string) config('app.key'),
            'DB_CONNECTION' => $driver,
            'DB_HOST'       => (string) ($connConfig['host'] ?? '127.0.0.1'),
            'DB_PORT'       => (string) ($connConfig['port'] ?? '3306'),
            'DB_DATABASE'   => (string) ($connConfig['database'] ?? ''),
            'DB_USERNAME'   => (string) ($connConfig['username'] ?? ''),
            'DB_PASSWORD'   => (string) ($connConfig['password'] ?? ''),
            'DB_SOCKET'     => (string) ($connConfig['unix_socket'] ?? ''),
            'CACHE_STORE'   => (string) config('cache.default', 'array'),
            'QUEUE_CONNECTION' => (string) config('queue.default', 'sync'),
        ]);
    }
}
