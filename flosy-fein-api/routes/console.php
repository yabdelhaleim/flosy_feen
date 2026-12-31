<?php

use App\Jobs\EvaluatePublicOutcomeJob;
use App\Jobs\SyncPlatformContentJob;
use App\Jobs\YouTubeReportingJob;
use App\Models\ContentItem;
use App\Models\GrowthCampaign;
use App\Models\PlatformConnection;
use App\Services\GrowthCopilotService;
use App\Services\Intelligence\Adapters\MetaFacebookAdapter;
use App\Services\Intelligence\Adapters\MetaInstagramAdapter;
use App\Services\Intelligence\Adapters\TikTokAdapter;
use App\Services\Intelligence\ArabicTopicNlpService;
use App\Services\Intelligence\ContentSyncService;
use App\Services\Intelligence\MetricNormalizationService;
use App\Services\Intelligence\PeriodicSnapshotArchiver;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('copilot:sync-daily', function (GrowthCopilotService $copilotService) {
    $campaigns = GrowthCampaign::with('user')
        ->where('status', 'active')
        ->whereIn('domain', ['content', 'coding', 'business', 'finance'])
        ->get();

    $synced = 0;
    $failed = 0;

    foreach ($campaigns as $campaign) {
        if (!$campaign->user) {
            continue;
        }
        try {
            $copilotService->syncCampaign($campaign->user, $campaign);
            $synced++;
        } catch (\Throwable $e) {
            $failed++;
            $this->warn("Campaign #{$campaign->id} sync failed: {$e->getMessage()}");
        }
    }

    $this->info("VANTA Co-Pilot daily sync finished: {$synced} synced, {$failed} failed.");
})->purpose('Sync active VANTA Growth Co-Pilot campaigns daily in the background');

Schedule::command('copilot:sync-daily')->dailyAt('08:00')->withoutOverlapping();

Artisan::command('intelligence:sync-active-channels', function () {
    if (!config('intelligence.channel_sync_enabled')) {
        $this->info('Intelligence channel sync disabled via config.');
        return;
    }

    $connections = PlatformConnection::where('platform', 'youtube')
        ->where('status', 'active')
        ->select(['id', 'user_id'])
        ->get();

    foreach ($connections as $conn) {
        SyncPlatformContentJob::dispatch((int) $conn->id, (int) $conn->user_id, 'daily', 'owned');
    }

    $this->info("Dispatched daily sync for {$connections->count()} active YouTube connections.");
})->purpose('Dispatch daily YouTube discovery & 0..30d periodic metric sync');

Artisan::command('intelligence:sync-early-window', function () {
    if (!config('intelligence.channel_sync_enabled')) {
        $this->info('Intelligence channel sync disabled via config.');
        return;
    }

    $connections = PlatformConnection::where('platform', 'youtube')
        ->where('status', 'active')
        ->select(['id', 'user_id'])
        ->get();

    foreach ($connections as $conn) {
        SyncPlatformContentJob::dispatch((int) $conn->id, (int) $conn->user_id, 'early_72h', 'owned');
    }

    $this->info("Dispatched early <72h sync for {$connections->count()} active YouTube connections.");
})->purpose('Dispatch offset <72h early periodic metric check');

Artisan::command('intelligence:scan-milestones', function (ContentSyncService $syncService) {
    if (!config('intelligence.channel_sync_enabled')) {
        $this->info('Intelligence milestone scanner disabled via config.');
        return;
    }

    $result = $syncService->scanAndDispatchDueMilestones(null, true);
    $this->info("Milestone scan complete: {$result['batches_dispatched']} batches, {$result['claims_count']} claims, {$result['expired_marked']} expired.");
})->purpose('Scan due milestone windows (24h/48h/7d/30d/90d/365d) grouped by credential principal');

Artisan::command('intelligence:sync-connection {id} {--user_id=}', function (ContentSyncService $syncService) {
    if (!config('intelligence.channel_sync_enabled')) {
        $this->warn('Intelligence channel sync disabled via config.');
        return 1;
    }

    $connectionId = (int) $this->argument('id');
    $conn = PlatformConnection::findOrFail($connectionId);
    $userIdOpt = $this->option('user_id');
    $expectedUserId = ($userIdOpt !== null && $userIdOpt !== '') ? (int) $userIdOpt : (int) $conn->user_id;

    $result = $syncService->syncConnectionManual($expectedUserId, $connectionId);
    $this->info("Manual sync finished for connection #{$connectionId}: {$result['status']} ({$result['items_synced']} items, {$result['quota_units']} units).");
    return 0;
})->purpose('Controlled manual sync for a single verified PlatformConnection');

Artisan::command('intelligence:tag-content-tokens {--limit=200}', function (ArabicTopicNlpService $nlp) {
    $limit = max(1, min(2000, (int) $this->option('limit')));
    $tagged = 0;

    ContentItem::whereNull('tokens_json')
        ->orWhereNull('angle_tag')
        ->orderBy('id', 'asc')
        ->limit($limit)
        ->get()
        ->each(function (ContentItem $item) use ($nlp, &$tagged) {
            $nlp->tagContentItem($item);
            $tagged++;
        });

    $this->info("Tagged AR/EN tokens and angles for {$tagged} content_items rows.");
    return 0;
})->purpose('Populate content_items.tokens_json and angle_tag using ArabicTopicNlpService');

Artisan::command('intelligence:calibrate-offline {--dataset=}', function (
    ArabicTopicNlpService $nlp,
    MetricNormalizationService $normalizer
) {
    $datasetPath = $this->option('dataset')
        ?: app_path('Services/Intelligence/Data/ar_en_topic_pairs.json');

    if (!is_file($datasetPath)) {
        $this->error("Labeled calibration dataset not found: {$datasetPath}");
        return 1;
    }

    $pairs = json_decode((string) file_get_contents($datasetPath), true);
    if (!is_array($pairs) || empty($pairs)) {
        $this->error('Invalid labeled pairs JSON payload.');
        return 1;
    }

    $eval = $nlp->calibrateAndEvaluatePairs($pairs);
    $this->info(json_encode($eval, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

    if (\Illuminate\Support\Facades\Schema::hasTable('content_items')) {
        $matureViews = ContentItem::where('platform', 'youtube')
            ->whereNotNull('published_at')
            ->where('published_at', '<=', now()->subDays(30))
            ->whereNotNull('latest_views')
            ->pluck('latest_views')
            ->all();

        if (count($matureViews) >= 5) {
            $robust = $normalizer->evaluateOutlierRobustness($matureViews);
            $this->info('Mature Catalog Outlier Robustness: ' . json_encode($robust));
        } else {
            $this->comment('Mature >=30d DB catalog has fewer than 5 rows; skipping live DB stability check.');
        }
    } else {
        $this->comment('content_items table not migrated on active connection; skipping live DB stability check.');
    }

    return 0;
})->purpose('Offline Phase 3 calibration & blind Macro-F1 evaluation for AR/EN NLP + Log-Median stability');

Artisan::command('intelligence:evaluate-public-outcomes', function () {
    if (!config('intelligence.public_feedback_enabled')) {
        $this->info('Public feedback evaluation disabled via config.');
        return 0;
    }

    EvaluatePublicOutcomeJob::dispatch(null);
    $this->info('Dispatched EvaluatePublicOutcomeJob for pending 7d outcomes.');
    return 0;
})->purpose('Evaluate >=7d public audience outcomes for confirmed published recommendations');

Artisan::command('intelligence:sync-youtube-analytics', function () {
    if (!config('intelligence.youtube_oauth_enabled')) {
        $this->info('YouTube OAuth Analytics sync disabled via config.');
        return 0;
    }

    $conns = PlatformConnection::where('platform', 'youtube')
        ->where('auth_mode', 'oauth')
        ->where('status', 'active')
        ->select(['id', 'user_id'])
        ->get();

    foreach ($conns as $c) {
        YouTubeReportingJob::dispatch((int) $c->id, (int) $c->user_id);
    }

    $this->info("Dispatched YouTubeReportingJob for {$conns->count()} active OAuth connections.");
    return 0;
})->purpose('Dispatch YouTube Analytics v2 & Reporting API reach ingestion for active OAuth channels');

Artisan::command('intelligence:archive-periodic-snapshots {--days=90}', function (PeriodicSnapshotArchiver $archiver) {
    $days = max(30, (int) $this->option('days'));
    $res = $archiver->archiveOldPeriodicSnapshots($days);
    $this->info("Archived {$res['archived']} old periodic snapshots (preserved {$res['remaining_milestones']} milestone rows).");
    return 0;
})->purpose('Move periodic snapshots older than 90d to archive while keeping 24h..365d milestones forever');

Artisan::command('intelligence:sync-multi-platform', function (
    MetaInstagramAdapter $ig,
    MetaFacebookAdapter $fb,
    TikTokAdapter $tt
) {
    $syncedConns = 0;
    $conns = PlatformConnection::whereIn('platform', ['instagram', 'facebook', 'tiktok'])
        ->where('auth_mode', 'oauth')
        ->where('status', 'active')
        ->get();

    foreach ($conns as $conn) {
        try {
            $count = match ($conn->platform) {
                'instagram' => config('intelligence.platforms.instagram_enabled') ? $ig->syncConnection($conn) : 0,
                'facebook'  => config('intelligence.platforms.facebook_enabled') ? $fb->syncConnection($conn) : 0,
                'tiktok'    => config('intelligence.platforms.tiktok_enabled') ? $tt->syncConnection($conn) : 0,
                default     => 0,
            };
            if ($count > 0) {
                $syncedConns++;
            }
        } catch (\Throwable $e) {
            $conn->update(['last_sync_error' => mb_substr($e->getMessage(), 0, 200)]);
        }
    }

    $this->info("Multi-platform sync completed across {$syncedConns} active connections.");
    return 0;
})->purpose('Sync enabled Instagram, Facebook, and TikTok OAuth connections cleanly');

Schedule::command('intelligence:sync-active-channels')->dailyAt('08:00')->timezone('UTC')->withoutOverlapping(15);
Schedule::command('intelligence:sync-early-window')->dailyAt('20:00')->timezone('UTC')->withoutOverlapping(15);
Schedule::command('intelligence:scan-milestones')->hourly()->withoutOverlapping(15);
Schedule::command('intelligence:evaluate-public-outcomes')->dailyAt('09:00')->timezone('UTC')->withoutOverlapping(15);
Schedule::command('intelligence:sync-youtube-analytics')->dailyAt('10:00')->timezone('UTC')->withoutOverlapping(15);
Schedule::command('intelligence:sync-multi-platform')->dailyAt('11:00')->timezone('UTC')->withoutOverlapping(15);

