<?php

namespace App\Services\Intelligence;

use App\Models\ActiveAdOpportunity;
use App\Services\Intelligence\Contracts\ActiveCampaignConnectorInterface;
use Carbon\Carbon;
use Illuminate\Support\Collection;

/**
 * Active Advertising Opportunity Matcher (Phase 10).
 * Depends ONLY on Phase 8 Brand Fit & verified campaign feeds (does NOT require Phase 9).
 * Enforces hard eligibility (min_p25_views & tier) and strict expiry filtering.
 */
class ActiveCampaignMatchingService implements ActiveCampaignConnectorInterface
{
    private const TIER_ORDER = [
        'nano'  => 1,
        'micro' => 2,
        'mid'   => 3,
        'macro' => 4,
    ];

    public function __construct(protected BrandFitScoringService $brandFit)
    {
    }

    public function providerName(): string
    {
        return 'first_party_brief';
    }

    /**
     * @return Collection<int, ActiveAdOpportunity>
     */
    public function fetchActiveCampaigns(?string $platform = null): Collection
    {
        $now = Carbon::now('UTC');
        $query = ActiveAdOpportunity::where('is_active', true)
            ->where('expires_at', '>', $now)
            ->orderBy('expires_at', 'asc');

        if ($platform !== null && $platform !== 'all') {
            $query->where(function ($q) use ($platform) {
                $q->where('platform', $platform)->orWhere('platform', 'all');
            });
        }

        return $query->limit(50)->get();
    }

    /**
     * Match verified active non-expired campaigns against creator's Phase 8 Brand Fit & P25 reach.
     *
     * @return array{
     *     eligible_campaigns: array<int, array<string, mixed>>,
     *     ineligible_count: int,
     *     p25_stable_views: int,
     *     commercial_tier: string
     * }
     */
    public function matchForUser(int $userId, ?string $platform = null): array
    {
        $fit = $this->brandFit->evaluateForUser($userId);
        $p25 = (int) ($fit['p25_stable_views'] ?? 0);
        $creatorTier = (string) ($fit['commercial_tier'] ?? 'nano');
        $creatorRank = self::TIER_ORDER[$creatorTier] ?? 1;

        $verticalScores = [];
        foreach ($fit['verticals'] ?? [] as $v) {
            $verticalScores[$v['vertical_slug']] = (float) ($v['fit_score'] ?? 0.0);
        }

        $campaigns = $this->fetchActiveCampaigns($platform);
        $eligible = [];
        $ineligible = 0;

        foreach ($campaigns as $camp) {
            $reqRank = self::TIER_ORDER[$camp->required_tier] ?? 1;
            $meetsViews = $p25 >= (int) $camp->min_p25_views;
            $meetsTier = $creatorRank >= $reqRank;

            if (!$meetsViews || !$meetsTier) {
                $ineligible++;
                continue;
            }

            $vScore = $verticalScores[$camp->vertical_slug] ?? 35.0;
            $eligible[] = [
                'id'              => $camp->id,
                'brand_name'      => $camp->brand_name,
                'vertical_slug'   => $camp->vertical_slug,
                'campaign_title'  => $camp->campaign_title,
                'platform'        => $camp->platform,
                'min_p25_views'   => $camp->min_p25_views,
                'required_tier'   => $camp->required_tier,
                'payout_model'    => $camp->payout_model,
                'payout_display'  => $camp->payout_display,
                'destination_url' => $camp->destination_url,
                'source_provider' => $camp->source_provider,
                'expires_at'      => $camp->expires_at->toIso8601String(),
                'match_score'     => round($vScore, 2),
            ];
        }

        usort($eligible, fn ($a, $b) => $b['match_score'] <=> $a['match_score']);

        return [
            'eligible_campaigns' => $eligible,
            'ineligible_count'   => $ineligible,
            'p25_stable_views'   => $p25,
            'commercial_tier'    => $creatorTier,
        ];
    }
}
