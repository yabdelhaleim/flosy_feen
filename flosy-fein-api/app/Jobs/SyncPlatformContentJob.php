<?php

namespace App\Jobs;

use App\Models\PlatformConnection;
use App\Services\Intelligence\ContentSyncService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class SyncPlatformContentJob implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /**
     * Single Laravel queue execution per chunk; retries belong cleanly to the sync/milestone state machine.
     */
    public int $tries = 1;
    public int $timeout = 60;
    public int $uniqueFor = 900;

    public function __construct(
        public readonly int $connectionId,
        public readonly int $expectedUserId,
        public readonly string $mode = 'daily',
        public readonly string $ownershipScope = 'owned',
    ) {
    }

    public function uniqueId(): string
    {
        return "sync_conn:{$this->connectionId}:{$this->expectedUserId}:{$this->mode}";
    }

    public function handle(ContentSyncService $syncService): void
    {
        if (!config('intelligence.channel_sync_enabled')) {
            return;
        }

        $connection = PlatformConnection::with('user')
            ->where('id', $this->connectionId)
            ->where('user_id', $this->expectedUserId)
            ->first();

        if ($connection === null || $connection->status !== 'active') {
            return;
        }

        $syncService->syncConnection($connection, $this->mode, null, $this->ownershipScope);
    }
}
