<?php

use App\Models\GrowthCampaign;
use App\Services\GrowthCopilotService;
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
