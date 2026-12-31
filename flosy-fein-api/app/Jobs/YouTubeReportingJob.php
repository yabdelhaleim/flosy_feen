<?php

namespace App\Jobs;

use App\Models\PlatformConnection;
use App\Services\Intelligence\Adapters\YouTubeAnalyticsAdapter;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class YouTubeReportingJob implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 1;
    public int $timeout = 60;
    public int $uniqueFor = 900;

    public function __construct(
        public readonly int $connectionId,
        public readonly int $expectedUserId
    ) {
    }

    public function uniqueId(): string
    {
        return "yt_reporting:{$this->connectionId}:{$this->expectedUserId}";
    }

    public function handle(YouTubeAnalyticsAdapter $analytics): void
    {
        if (!config('intelligence.youtube_oauth_enabled')) {
            return;
        }

        $connection = PlatformConnection::where('id', $this->connectionId)
            ->where('user_id', $this->expectedUserId)
            ->where('platform', 'youtube')
            ->where('auth_mode', 'oauth')
            ->where('status', 'active')
            ->first();

        if ($connection === null) {
            return;
        }

        $analytics->syncAnalyticsMetrics($connection);
        $analytics->syncReachReportingCsv($connection);
        $connection->update(['last_synced_at' => now('UTC'), 'last_sync_error' => null]);
    }
}
