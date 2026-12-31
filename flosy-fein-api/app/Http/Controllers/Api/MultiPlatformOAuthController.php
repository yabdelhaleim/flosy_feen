<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ContentItem;
use App\Models\PlatformConnection;
use App\Services\Intelligence\Adapters\MetaFacebookAdapter;
use App\Services\Intelligence\Adapters\MetaInstagramAdapter;
use App\Services\Intelligence\Adapters\TikTokAdapter;
use App\Services\Intelligence\ContentSnapshotRecorder;
use App\Services\Intelligence\CrossPlatformProfilerService;
use App\Services\Intelligence\OAuthStateManager;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class MultiPlatformOAuthController extends Controller
{
    private const SUPPORTED = ['instagram', 'facebook', 'tiktok'];

    public function __construct(
        protected OAuthStateManager $stateManager,
        protected ContentSnapshotRecorder $recorder,
        protected MetaInstagramAdapter $igAdapter,
        protected MetaFacebookAdapter $fbAdapter,
        protected TikTokAdapter $tiktokAdapter,
        protected CrossPlatformProfilerService $profiler
    ) {
    }

    public function status(Request $request)
    {
        $userId = (int) $request->user()->id;
        $connections = PlatformConnection::where('user_id', $userId)
            ->whereIn('platform', self::SUPPORTED)
            ->orderBy('id', 'desc')
            ->get();

        $platformSummaries = [];
        foreach (self::SUPPORTED as $plat) {
            $platItems = ContentItem::where('user_id', $userId)
                ->where('platform', $plat)
                ->where('ownership_scope', 'owned')
                ->orderByDesc('published_at')
                ->orderByDesc('id')
                ->limit(50)
                ->get();

            $platformSummaries[$plat] = [
                'items_count'    => $platItems->count(),
                'views_count'    => $platItems->whereNotNull('latest_views')->count(),
                'total_views'    => (int) $platItems->sum(fn (ContentItem $i) => (int) ($i->latest_views ?? 0)),
                'total_likes'    => (int) $platItems->sum(fn (ContentItem $i) => (int) ($i->latest_likes ?? 0)),
                'total_comments' => (int) $platItems->sum(fn (ContentItem $i) => (int) ($i->latest_comments ?? 0)),
                'recent_items'   => $platItems->take(5)->map(fn (ContentItem $i) => [
                    'id'           => $i->id,
                    'title'        => $i->title_or_caption,
                    'url'          => $i->url,
                    'format'       => $i->format,
                    'views'        => $i->latest_views,
                    'likes'        => $i->latest_likes,
                    'comments'     => $i->latest_comments,
                    'published_at' => $i->published_at?->toIso8601String(),
                ])->values(),
            ];
        }

        return response()->json([
            'status' => 'success',
            'data'   => [
                'flags' => [
                    'instagram' => (bool) config('intelligence.platforms.instagram_enabled'),
                    'facebook'  => (bool) config('intelligence.platforms.facebook_enabled'),
                    'tiktok'    => (bool) config('intelligence.platforms.tiktok_enabled'),
                ],
                'connections'        => $connections,
                'profile'            => $this->profiler->buildProfile($userId),
                'platform_summaries' => $platformSummaries,
            ],
        ]);
    }

    public function connect(Request $request, string $platform)
    {
        $platform = strtolower(trim($platform));
        $this->assertSupportedAndEnabled($platform);

        $state = $this->stateManager->issueState((int) $request->user()->id, $platform);
        $redirectUri = rtrim((string) config('app.url', 'http://localhost'), '/') . "/api/oauth/platforms/{$platform}/callback";

        if ($platform === 'tiktok') {
            $clientKey = (string) config('services.tiktok.client_key', '');
            if ($clientKey === '') {
                return response()->json(['status' => 'error', 'message' => 'إعدادات TikTok OAuth غير مكتملة.'], 422);
            }
            $authUrl = 'https://www.tiktok.com/v2/auth/authorize/?' . http_build_query([
                'client_key'    => $clientKey,
                'scope'         => 'user.info.basic,user.info.stats,video.list',
                'response_type' => 'code',
                'redirect_uri'  => $redirectUri,
                'state'         => $state,
            ]);
        } else {
            $appId = (string) config('services.meta.app_id', '');
            if ($appId === '') {
                return response()->json(['status' => 'error', 'message' => 'إعدادات Meta OAuth غير مكتملة.'], 422);
            }
            $loginConfigId = trim((string) config('services.meta.login_config_id', ''));
            $params = [
                'client_id'     => $appId,
                'redirect_uri'  => $redirectUri,
                'response_type' => 'code',
                'auth_type'     => 'rerequest',
                'state'         => $state,
            ];
            if ($loginConfigId !== '') {
                // Facebook Login for Business uses config_id as the authoritative source for scopes & assets
                $params['config_id'] = $loginConfigId;
            } else {
                $params['scope'] = $platform === 'instagram'
                    ? 'instagram_basic,instagram_manage_insights,pages_show_list,pages_read_engagement'
                    : 'pages_show_list,pages_read_engagement,read_insights';
            }
            $authUrl = 'https://www.facebook.com/v21.0/dialog/oauth?' . http_build_query($params);
        }

        return response()->json([
            'status' => 'success',
            'data'   => ['auth_url' => $authUrl, 'state' => $state, 'platform' => $platform],
        ]);
    }

    public function callback(Request $request, string $platform)
    {
        $platform = strtolower(trim($platform));
        $this->assertSupportedAndEnabled($platform);

        $validated = $request->validate([
            'code'                => 'required|string|max:2048',
            'state'               => 'required|string|min:20|max:128',
            'external_account_id' => 'nullable|string|max:128',
        ]);

        try {
            $stateData = $this->stateManager->consumeState($validated['state'], $platform);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }

        $redirectUri = rtrim((string) config('app.url', 'http://localhost'), '/') . "/api/oauth/platforms/{$platform}/callback";
        $requestedAccountId = isset($validated['external_account_id']) ? trim((string) $validated['external_account_id']) : null;
        $accountName = null;
        $accountHandle = null;

        if ($platform === 'tiktok') {
            $res = Http::timeout(8)->asForm()->post('https://open.tiktokapis.com/v2/oauth/token/', [
                'client_key'    => (string) config('services.tiktok.client_key', ''),
                'client_secret' => (string) config('services.tiktok.client_secret', ''),
                'code'          => $validated['code'],
                'grant_type'    => 'authorization_code',
                'redirect_uri'  => $redirectUri,
            ]);
            if (!$res->successful() || empty($res->json('access_token'))) {
                return response()->json(['status' => 'error', 'message' => 'تعذر استبدال رمز TikTok OAuth.'], 422);
            }
            $accessToken = (string) $res->json('access_token');
            $refreshToken = $res->json('refresh_token');
            $externalId = trim((string) ($res->json('open_id') ?? ''));

            if ($externalId === '') {
                $userRes = Http::timeout(8)->withToken($accessToken)->get('https://open.tiktokapis.com/v2/user/info/', [
                    'fields' => 'open_id,display_name,username',
                ]);
                if ($userRes->successful()) {
                    $externalId = trim((string) ($userRes->json('data.user.open_id') ?? ''));
                    $accountName = $userRes->json('data.user.display_name');
                    $accountHandle = !empty($userRes->json('data.user.username')) ? '@' . ltrim((string) $userRes->json('data.user.username'), '@') : null;
                }
            }

            if ($externalId === '') {
                return response()->json(['status' => 'error', 'message' => 'تعذر التحقق من هوية حساب TikTok عبر API الرسمي.'], 422);
            }
            if ($requestedAccountId !== null && $requestedAccountId !== '' && $requestedAccountId !== $externalId) {
                return response()->json(['status' => 'error', 'message' => 'عدم تطابق معرّف حساب TikTok مع التوكن المصرح به.'], 422);
            }
        } else {
            $res = Http::timeout(8)->get('https://graph.facebook.com/v21.0/oauth/access_token', [
                'client_id'     => (string) config('services.meta.app_id', ''),
                'client_secret' => (string) config('services.meta.app_secret', ''),
                'redirect_uri'  => $redirectUri,
                'code'          => $validated['code'],
            ]);
            if (!$res->successful() || empty($res->json('access_token'))) {
                $msg = 'تعذر استبدال رمز Meta OAuth.';
                if (!$request->expectsJson()) {
                    $frontendUrl = rtrim((string) config('app.url', 'https://floseyfeen.remotelly1.site'), '/');

                    return redirect()->away($frontendUrl . '/account?oauth=error&platform=' . $platform . '&reason=' . urlencode($msg));
                }

                return response()->json(['status' => 'error', 'message' => $msg], 422);
            }
            $accessToken = (string) $res->json('access_token');
            $refreshToken = null;

            $verified = $this->resolveVerifiedMetaAccount($platform, $accessToken, $requestedAccountId);
            if ($verified === null) {
                $msg = $platform === 'instagram'
                    ? 'لم يتم العثور على حساب إنستجرام أعمال مربوط بصفحة فيسبوك مصرح بها. تأكد من تفعيل صلاحية الصفحات وإنستجرام أثناء الربط.'
                    : 'لم تظهر أي صفحة فيسبوك مصرح بها. تأكد من اختيار الصفحة داخل شاشة الصلاحيات أو تفعيل أصل «صفحات» في تكوين Meta.';
                if (!$request->expectsJson()) {
                    $frontendUrl = rtrim((string) config('app.url', 'https://floseyfeen.remotelly1.site'), '/');

                    return redirect()->away($frontendUrl . '/account?oauth=error&platform=' . $platform . '&reason=' . urlencode($msg));
                }

                return response()->json([
                    'status'  => 'error',
                    'message' => $msg,
                ], 422);
            }

            $externalId = $verified['external_account_id'];
            $accountName = $verified['account_name'];
            $accountHandle = $verified['account_handle'];
            if (!empty($verified['access_token'])) {
                $accessToken = (string) $verified['access_token'];
            }
        }

        $userId = $stateData['user_id'];
        $conn = PlatformConnection::updateOrCreate(
            [
                'user_id'             => $userId,
                'platform'            => $platform,
                'external_account_id' => $externalId,
            ],
            [
                'account_name'     => $accountName,
                'account_handle'   => $accountHandle,
                'account_type'     => $platform === 'facebook' ? 'page' : 'creator',
                'auth_mode'        => 'oauth',
                'access_token'     => $accessToken,
                'refresh_token'    => $refreshToken,
                'token_expires_at' => Carbon::now('UTC')->addDays(30),
                'status'           => 'active',
                'last_sync_error'  => null,
            ]
        );

        if (!$request->expectsJson()) {
            $frontendUrl = rtrim((string) config('app.url', 'https://floseyfeen.remotelly1.site'), '/');

            return redirect()->away($frontendUrl . "/account?oauth=success&platform={$platform}");
        }

        return response()->json([
            'status'  => 'success',
            'message' => "تم ربط حساب {$platform} بنجاح ✅",
            'data'    => $conn,
        ]);
    }

    public function syncNow(Request $request, string $platform)
    {
        $platform = strtolower(trim($platform));
        $this->assertSupportedAndEnabled($platform);

        $validated = $request->validate(['connection_id' => 'nullable|integer|min:1']);
        $query = PlatformConnection::where('user_id', $request->user()->id)
            ->where('platform', $platform)
            ->where('auth_mode', 'oauth')
            ->where('status', 'active');

        if (!empty($validated['connection_id'])) {
            $query->where('id', (int) $validated['connection_id']);
        }

        $conn = $query->firstOrFail();

        $synced = match ($platform) {
            'instagram' => $this->igAdapter->syncConnection($conn),
            'facebook'  => $this->fbAdapter->syncConnection($conn),
            'tiktok'    => $this->tiktokAdapter->syncConnection($conn),
        };
        $conn->update(['last_synced_at' => Carbon::now('UTC'), 'last_sync_error' => null]);

        return response()->json([
            'status'  => 'success',
            'data'    => ['items_synced' => $synced],
        ]);
    }

    public function disconnect(Request $request, string $platform)
    {
        $platform = strtolower(trim($platform));
        if (!in_array($platform, self::SUPPORTED, true)) {
            abort(404);
        }

        $validated = $request->validate(['connection_id' => 'required|integer|min:1']);
        $conn = PlatformConnection::where('user_id', $request->user()->id)
            ->where('platform', $platform)
            ->findOrFail((int) $validated['connection_id']);

        $disconnected = $this->recorder->disconnectConnection($conn, 'disconnected');

        return response()->json([
            'status' => 'success',
            'data'   => $disconnected,
        ]);
    }

    private function assertSupportedAndEnabled(string $platform): void
    {
        if (!in_array($platform, self::SUPPORTED, true)) {
            abort(404);
        }

        $enabled = match ($platform) {
            'instagram' => (bool) config('intelligence.platforms.instagram_enabled'),
            'facebook'  => (bool) config('intelligence.platforms.facebook_enabled'),
            'tiktok'    => (bool) config('intelligence.platforms.tiktok_enabled'),
        };

        if (!$enabled) {
            abort(403, "Platform '{$platform}' connector is currently disabled.");
        }
    }

    /**
     * Authoritatively resolve and verify the Facebook Page or linked Instagram Business account from Meta Graph API.
     * Supports both classic /me/accounts and Facebook Login for Business granular_scopes via /debug_token fallback.
     *
     * @return ?array{external_account_id: string, account_name: ?string, account_handle: ?string, access_token?: ?string}
     */
    private function resolveVerifiedMetaAccount(string $platform, string $accessToken, ?string $requestedId): ?array
    {
        $fields = $platform === 'instagram'
            ? 'id,name,username,access_token,instagram_business_account{id,username,name},connected_instagram_account{id,username,name}'
            : 'id,name,username,access_token';

        $candidates = [];

        // 1. Primary path: /me/accounts
        $res = Http::timeout(8)->get('https://graph.facebook.com/v21.0/me/accounts', [
            'fields'       => $fields,
            'limit'        => 50,
            'access_token' => $accessToken,
        ]);

        if ($res->successful()) {
            foreach ($res->json('data') ?? [] as $page) {
                $cand = $this->extractMetaCandidateFromPage($platform, $page);
                if ($cand !== null) {
                    $candidates[$cand['external_account_id']] = $cand;
                }
            }
        }

        // 2. Fallback for Facebook Login for Business (Business Portfolio assets often yield empty /me/accounts)
        if (empty($candidates)) {
            $appId = (string) config('services.meta.app_id', '');
            $appSecret = (string) config('services.meta.app_secret', '');
            if ($appId !== '' && $appSecret !== '') {
                $debugRes = Http::timeout(8)->get('https://graph.facebook.com/v21.0/debug_token', [
                    'input_token'  => $accessToken,
                    'access_token' => "{$appId}|{$appSecret}",
                ]);
                if ($debugRes->successful()) {
                    $granular = $debugRes->json('data.granular_scopes') ?? [];
                    $pageIds = [];
                    $igIds = [];

                    foreach ($granular as $g) {
                        $scope = (string) ($g['scope'] ?? '');
                        $ids = array_filter(array_map('strval', $g['target_ids'] ?? []));
                        if (empty($ids)) {
                            continue;
                        }
                        if (in_array($scope, ['pages_show_list', 'pages_read_engagement', 'read_insights'], true)) {
                            $pageIds = array_merge($pageIds, $ids);
                        }
                        if (in_array($scope, ['instagram_basic', 'instagram_manage_insights'], true)) {
                            $igIds = array_merge($igIds, $ids);
                        }
                    }

                    if ($platform === 'instagram') {
                        foreach (array_unique($igIds) as $igId) {
                            $igRes = Http::timeout(6)->get("https://graph.facebook.com/v21.0/{$igId}", [
                                'fields'       => 'id,username,name',
                                'access_token' => $accessToken,
                            ]);
                            if ($igRes->successful() && !empty($igRes->json('id'))) {
                                $candidates[(string) $igRes->json('id')] = [
                                    'external_account_id' => (string) $igRes->json('id'),
                                    'account_name'        => $igRes->json('name') ?? $igRes->json('username'),
                                    'account_handle'      => $igRes->json('username') ? '@' . ltrim((string) $igRes->json('username'), '@') : null,
                                ];
                            }
                        }
                    }

                    if (empty($candidates)) {
                        foreach (array_unique($pageIds) as $pageId) {
                            $pageRes = Http::timeout(6)->get("https://graph.facebook.com/v21.0/{$pageId}", [
                                'fields'       => $fields,
                                'access_token' => $accessToken,
                            ]);
                            if ($pageRes->successful() && !empty($pageRes->json('id'))) {
                                $cand = $this->extractMetaCandidateFromPage($platform, $pageRes->json());
                                if ($cand !== null) {
                                    $candidates[$cand['external_account_id']] = $cand;
                                }
                            }
                        }
                    }
                }
            }
        }

        if (empty($candidates)) {
            return null;
        }

        $list = array_values($candidates);
        if ($requestedId !== null && $requestedId !== '') {
            foreach ($list as $cand) {
                if ($cand['external_account_id'] === $requestedId) {
                    return $cand;
                }
            }

            return null;
        }

        return $list[0];
    }

    /**
     * @param  array<string, mixed>  $page
     * @return ?array{external_account_id: string, account_name: ?string, account_handle: ?string, access_token?: ?string}
     */
    private function extractMetaCandidateFromPage(string $platform, array $page): ?array
    {
        if ($platform === 'facebook' && !empty($page['id'])) {
            return [
                'external_account_id' => (string) $page['id'],
                'account_name'        => $page['name'] ?? null,
                'account_handle'      => !empty($page['username']) ? '@' . ltrim((string) $page['username'], '@') : null,
                'access_token'        => !empty($page['access_token']) ? (string) $page['access_token'] : null,
            ];
        }

        if ($platform === 'instagram') {
            $ig = !empty($page['instagram_business_account']['id'])
                ? $page['instagram_business_account']
                : (!empty($page['connected_instagram_account']['id']) ? $page['connected_instagram_account'] : null);
            if ($ig !== null) {
                return [
                    'external_account_id' => (string) $ig['id'],
                    'account_name'        => $ig['name'] ?? ($ig['username'] ?? $page['name'] ?? null),
                    'account_handle'      => !empty($ig['username']) ? '@' . ltrim((string) $ig['username'], '@') : null,
                    'access_token'        => !empty($page['access_token']) ? (string) $page['access_token'] : null,
                ];
            }
        }

        return null;
    }
}
