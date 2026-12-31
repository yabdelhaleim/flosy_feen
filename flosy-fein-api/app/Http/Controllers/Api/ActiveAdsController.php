<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActiveAdOpportunity;
use App\Models\User;
use App\Services\Intelligence\Adapters\YouTubePublicAdapter;
use App\Services\Intelligence\ActiveCampaignMatchingService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ActiveAdsController extends Controller
{
    public function __construct(
        protected ActiveCampaignMatchingService $matcher,
        protected YouTubePublicAdapter $urlGuard
    ) {
    }

    public function index(Request $request)
    {
        if (!config('intelligence.active_ads_enabled')) {
            return response()->json([
                'status'  => 'error',
                'message' => 'سوق الفرص الإعلانية النشطة موقوف حالياً عبر الإعدادات.',
            ], 403);
        }

        $platform = $request->query('platform');
        $res = $this->matcher->matchForUser(
            (int) $request->user()->id,
            is_string($platform) ? $platform : null
        );

        return response()->json([
            'status' => 'success',
            'data'   => $res,
        ]);
    }

    public function storeBrief(Request $request)
    {
        if (!config('intelligence.active_ads_enabled')) {
            return response()->json([
                'status'  => 'error',
                'message' => 'سوق الفرص الإعلانية النشطة موقوف حالياً عبر الإعدادات.',
            ], 403);
        }

        if (!$this->isAuthorizedBriefPublisher($request->user())) {
            return response()->json([
                'status'  => 'error',
                'message' => 'غير مصرح لك بنشر حملات إعلانية عامة.',
            ], 403);
        }

        $validated = $request->validate([
            'brand_name'      => 'required|string|min:2|max:120',
            'vertical_slug'   => 'required|string|max:64',
            'campaign_title'  => 'required|string|min:3|max:200',
            'platform'        => ['nullable', 'string', Rule::in(['youtube', 'instagram', 'facebook', 'tiktok', 'all'])],
            'min_p25_views'   => 'required|integer|min:0|max:10000000',
            'required_tier'   => ['required', 'string', Rule::in(['nano', 'micro', 'mid', 'macro'])],
            'payout_model'    => ['nullable', 'string', Rule::in(['cpa_fixed', 'cpm', 'flat_sponsorship', 'affiliate'])],
            'payout_display'  => 'required|string|max:120',
            'destination_url' => 'nullable|url:https|max:500',
            'expires_at'      => 'required|date|after:now',
        ]);

        if (!empty($validated['destination_url'])) {
            try {
                $this->urlGuard->assertSafeExternalUrl($validated['destination_url'], false);
            } catch (\InvalidArgumentException $e) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'رابط الحملة غير مسموح به أمنياً.',
                ], 422);
            }
        }

        $opp = ActiveAdOpportunity::create([
            'brand_name'      => $validated['brand_name'],
            'vertical_slug'   => $validated['vertical_slug'],
            'campaign_title'  => $validated['campaign_title'],
            'platform'        => $validated['platform'] ?? 'youtube',
            'min_p25_views'   => $validated['min_p25_views'],
            'required_tier'   => $validated['required_tier'],
            'payout_model'    => $validated['payout_model'] ?? 'cpa_fixed',
            'payout_display'  => $validated['payout_display'],
            'destination_url' => $validated['destination_url'] ?? null,
            'source_provider' => 'first_party_brief',
            'expires_at'      => $validated['expires_at'],
            'is_active'       => true,
        ]);

        return response()->json([
            'status' => 'success',
            'data'   => $opp,
        ], 201);
    }

    private function isAuthorizedBriefPublisher(?User $user): bool
    {
        if ($user === null) {
            return false;
        }
        if ($user->is_admin) {
            return true;
        }
        $allowlist = config('intelligence.active_ads_admin_emails', []);

        return in_array(strtolower((string) $user->email), is_array($allowlist) ? $allowlist : [], true);
    }
}
