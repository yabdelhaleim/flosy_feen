<?php

namespace App\Jobs;

use App\Services\Intelligence\ContentSyncService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class ScanDueMilestonesJob implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /**
     * Per-item retry ownership lives inside ContentSyncService's milestone state machine (max 3 retries).
     */
    public int $tries = 1;
    public int $timeout = 60;
    public int $uniqueFor = 900;

    /**
     * @param  array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>  $claims
     */
    public function __construct(
        public readonly string $principal,
        public readonly int $anchorConnectionId,
        public readonly array $claims,
    ) {
    }

    public function uniqueId(): string
    {
        $claimTokens = array_column($this->claims, 'lease_token');

        return 'ms_batch:' . $this->principal . ':' . md5(json_encode($claimTokens));
    }

    public function handle(ContentSyncService $syncService): void
    {
        if (!config('intelligence.channel_sync_enabled')) {
            $syncService->releaseDisabledClaims($this->claims);

            return;
        }

        $syncService->executeClaimedMilestoneBatch($this->principal, $this->anchorConnectionId, $this->claims);
    }
}
