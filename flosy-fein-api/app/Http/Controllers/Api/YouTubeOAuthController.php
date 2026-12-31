<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\PlatformConnection;
use App\Services\Intelligence\Adapters\YouTubeAnalyticsAdapter;
use App\Services\Intelligence\ContentSnapshotRecorder;
use App\Services\Intelligence\OAuthStateManager;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class YouTubeOAuthController extends Controller
{
    public function __construct(
        protected OAuthStateManager $stateManager,
        protected YouTubeAnalyticsAdapter $analytics,
        protected ContentSnapshotRecorder $recorder
    ) {
    }

    /**
     * Issue an authenticated, single-use Google OAuth consent URL for YouTube Data + Analytics read-only scopes.
     */
    public function connect(Request $request)
    {
        $clientId = (string) config('services.google.client_id', '');
        if ($clientId === '') {
            return response()->json([
                'status'  => 'error',
                'message' => 'إعدادات Google OAuth غير مكتملة على السيرفر حالياً.',
            ], 422);
        }

        $state = $this->stateManager->issueState((int) $request->user()->id, 'youtube');
        $redirectUri = $this->resolveRedirectUri();
        $scopes = implode(' ', config('intelligence.oauth.youtube_scopes', [
            'https://www.googleapis.com/auth/youtube.readonly',
            'https://www.googleapis.com/auth/yt-analytics.readonly',
        ]));

        $url = 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
            'client_id'              => $clientId,
            'redirect_uri'           => $redirectUri,
            'response_type'          => 'code',
            'scope'                  => $scopes,
            'access_type'            => 'offline',
            'include_granted_scopes' => 'true',
            'prompt'                 => 'consent',
            'state'                  => $state,
        ]);

        return response()->json([
            'status' => 'success',
            'data'   => ['auth_url' => $url, 'state' => $state],
        ]);
    }

    /**
     * Handle Google OAuth 2.0 callback, verify single-use CSRF state bound to user_id,
     * exchange code for encrypted tokens, and upsert verified PlatformConnection.
     */
    public function callback(Request $request)
    {
        $validated = $request->validate([
            'code'  => 'required|string|max:2048',
            'state' => 'required|string|min:20|max:128',
        ]);

        try {
            $stateData = $this->stateManager->consumeState($validated['state'], 'youtube');
        } catch (\InvalidArgumentException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }

        $tokenRes = Http::timeout(8)->asForm()->post('https://oauth2.googleapis.com/token', [
            'code'          => $validated['code'],
            'client_id'     => (string) config('services.google.client_id', ''),
            'client_secret' => (string) config('services.google.client_secret', ''),
            'redirect_uri'  => $this->resolveRedirectUri(),
            'grant_type'    => 'authorization_code',
        ]);

        if (!$tokenRes->successful() || empty($tokenRes->json('access_token'))) {
            return response()->json([
                'status'  => 'error',
                'message' => 'تعذر استبدال رمز تفويض Google OAuth.',
            ], 422);
        }

        $accessToken = (string) $tokenRes->json('access_token');
        $refreshToken = $tokenRes->json('refresh_token');
        $expiresIn = max(60, (int) ($tokenRes->json('expires_in') ?? 3600));
        $grantedScopes = array_values(array_filter(explode(' ', (string) ($tokenRes->json('scope') ?? ''))));

        try {
            $profile = $this->analytics->fetchOwnedChannelProfile($accessToken);
        } catch (RuntimeException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }

        $userId = $stateData['user_id'];

        $existing = PlatformConnection::where('user_id', $userId)
            ->where('platform', 'youtube')
            ->where('external_account_id', $profile['external_account_id'])
            ->first();

        $attrs = [
            'account_handle'   => $profile['account_handle'] ?? $existing?->account_handle,
            'account_name'     => $profile['account_name'] ?? $existing?->account_name,
            'account_type'     => 'channel',
            'auth_mode'        => 'oauth',
            'access_token'     => $accessToken,
            'scopes_json'      => !empty($grantedScopes) ? $grantedScopes : ($existing?->scopes_json ?? config('intelligence.oauth.youtube_scopes')),
            'token_expires_at' => Carbon::now('UTC')->addSeconds($expiresIn),
            'status'           => 'active',
            'last_sync_error'  => null,
        ];
        if (!empty($refreshToken)) {
            $attrs['refresh_token'] = $refreshToken;
        }

        if ($existing) {
            $existing->update($attrs);
            $conn = $existing->fresh();
        } else {
            $conn = PlatformConnection::create(array_merge([
                'user_id'             => $userId,
                'platform'            => 'youtube',
                'external_account_id' => $profile['external_account_id'],
            ], $attrs));
        }

        if (!$request->expectsJson()) {
            $frontendUrl = rtrim((string) config('app.url', 'https://floseyfeen.remotelly1.site'), '/');

            return redirect()->away($frontendUrl . '/account?oauth=success&platform=youtube');
        }

        return response()->json([
            'status'  => 'success',
            'message' => 'تم ربط قناة يوتيوب الرسمية بنجاح ✅',
            'data'    => $conn,
        ]);
    }

    /**
     * Return user's YouTube connection status + aggregated Analytics/Reporting summary (CTR/Impressions/AVD).
     */
    public function status(Request $request)
    {
        $userId = (int) $request->user()->id;
        $connections = PlatformConnection::where('user_id', $userId)
            ->where('platform', 'youtube')
            ->orderBy('id', 'desc')
            ->get();

        $analyticsSummary = ContentMetricSnapshot::query()
            ->join('content_items', 'content_items.id', '=', 'content_metric_snapshots.content_item_id')
            ->where('content_items.user_id', $userId)
            ->where('content_items.platform', 'youtube')
            ->whereIn('content_metric_snapshots.source_mode', ['youtube_analytics_v2', 'youtube_reporting_a1'])
            ->selectRaw('
                COUNT(DISTINCT content_items.id) as videos_count,
                AVG(content_metric_snapshots.ctr) as avg_ctr,
                SUM(COALESCE(content_metric_snapshots.impressions, 0)) as total_impressions,
                AVG(content_metric_snapshots.avg_watch_sec) as avg_watch_sec
            ')
            ->first();

        $ytItems = ContentItem::where('user_id', $userId)
            ->where('platform', 'youtube')
            ->where('ownership_scope', 'owned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        return response()->json([
            'status' => 'success',
            'data'   => [
                'connections'       => $connections,
                'analytics_summary' => [
                    'videos_count'      => (int) ($analyticsSummary->videos_count ?? 0),
                    'avg_ctr'           => $analyticsSummary && $analyticsSummary->avg_ctr !== null ? round((float) $analyticsSummary->avg_ctr, 2) : null,
                    'total_impressions' => (int) ($analyticsSummary->total_impressions ?? 0),
                    'avg_watch_sec'     => $analyticsSummary && $analyticsSummary->avg_watch_sec !== null ? round((float) $analyticsSummary->avg_watch_sec, 1) : null,
                ],
                'content_summary' => [
                    'items_count'    => $ytItems->count(),
                    'total_views'    => (int) $ytItems->sum(fn (ContentItem $i) => (int) ($i->latest_views ?? 0)),
                    'total_likes'    => (int) $ytItems->sum(fn (ContentItem $i) => (int) ($i->latest_likes ?? 0)),
                    'total_comments' => (int) $ytItems->sum(fn (ContentItem $i) => (int) ($i->latest_comments ?? 0)),
                    'recent_items'   => $ytItems->take(5)->map(fn (ContentItem $i) => [
                        'id'           => $i->id,
                        'title'        => $i->title_or_caption,
                        'url'          => $i->url,
                        'format'       => $i->format,
                        'views'        => $i->latest_views,
                        'likes'        => $i->latest_likes,
                        'comments'     => $i->latest_comments,
                        'published_at' => $i->published_at?->toIso8601String(),
                    ])->values(),
                ],
            ],
        ]);
    }

    /**
     * Trigger immediate Analytics v2 + Reporting API sync for a user-owned active OAuth connection.
     */
    public function syncNow(Request $request)
    {
        $validated = $request->validate([
            'connection_id' => 'nullable|integer|min:1',
        ]);

        $query = PlatformConnection::where('user_id', $request->user()->id)
            ->where('platform', 'youtube')
            ->where('auth_mode', 'oauth')
            ->where('status', 'active');

        if (!empty($validated['connection_id'])) {
            $query->where('id', (int) $validated['connection_id']);
        }

        $conn = $query->firstOrFail();

        $analyticsRes = $this->analytics->syncAnalyticsMetrics($conn);
        $reportingRes = $this->analytics->syncReachReportingCsv($conn);
        $conn->update(['last_synced_at' => Carbon::now('UTC'), 'last_sync_error' => null]);

        return response()->json([
            'status'  => 'success',
            'message' => 'تم تحديث تحليلات YouTube Analytics وCTR بنجاح 📊',
            'data'    => [
                'analytics' => $analyticsRes,
                'reporting' => $reportingRes,
            ],
        ]);
    }

    /**
     * Safely disconnect/revoke OAuth credentials while preserving all historical content & snapshots.
     */
    public function disconnect(Request $request)
    {
        $validated = $request->validate([
            'connection_id' => 'required|integer|min:1',
        ]);

        $conn = PlatformConnection::where('user_id', $request->user()->id)
            ->where('platform', 'youtube')
            ->findOrFail((int) $validated['connection_id']);

        $disconnected = $this->recorder->disconnectConnection($conn, 'disconnected');

        return response()->json([
            'status'  => 'success',
            'message' => 'تم فصل ربط يوتيوب مع الاحتفاظ بكل بياناتك التاريخية.',
            'data'    => $disconnected,
        ]);
    }

    private function resolveRedirectUri(): string
    {
        $base = rtrim((string) config('app.url', 'http://localhost'), '/');
        $configured = trim((string) config('services.google.youtube_redirect', ''));

        return $configured !== '' ? $configured : ($base . '/api/oauth/youtube/callback');
    }
}
