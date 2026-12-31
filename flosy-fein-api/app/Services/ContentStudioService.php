<?php

namespace App\Services;

use App\Models\Goal;
use App\Models\GoalTask;
use App\Models\User;
use App\Services\Intelligence\ArabicTopicNlpService;
use App\Services\Intelligence\ContentStrategyPlanner;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class ContentStudioService
{
    private const CACHE_TTL_SECONDS = 1800; // 30 دقيقة كاش لتقليل استهلاك الحصة

    public function __construct(protected ?ArabicTopicNlpService $topicNlp = null)
    {
    }

    /**
     * اختيار مفتاح YouTube API (أولوية لمفتاح المستخدم المشفر ثم مفتاح السيرفر)
     */
    public function resolveApiKey(?User $user): array
    {
        if ($user && !empty($user->youtube_api_key)) {
            return ['key' => trim($user->youtube_api_key), 'source' => 'user_key'];
        }

        $serverKey = config('services.youtube.key');
        if (!empty($serverKey)) {
            return ['key' => trim($serverKey), 'source' => 'server_key'];
        }

        return ['key' => null, 'source' => 'free_feeds'];
    }

    /**
     * البحث الشامل وتوليد الأفكار (يجمع بين YouTube API v3 أو المصادر المجانية + خوارزميات التحليل)
     */
    public function researchTopic(
        ?User $user,
        string $keyword,
        string $region = 'EG',
        string $format = 'all'
    ): array {
        $keyword = trim($keyword);
        $region = in_array(strtoupper($region), ['EG', 'SA', 'AE', 'US', 'GLOBAL']) ? strtoupper($region) : 'EG';
        $apiInfo = $this->resolveApiKey($user);

        // 1. سحب اقتراحات البحث الحقيقية من يوتيوب (مجاني بدون مفتاح)
        $suggestions = $this->fetchYouTubeAutocomplete($keyword);

        // 2. سحب ترندات جوجل اليومية للدولة المختارة (مجاني بدون مفتاح)
        $googleTrends = $this->fetchGoogleTrends($region === 'GLOBAL' ? 'EG' : $region);

        // 3. سحب بيانات الفيديوهات وتحليل الـ Outliers
        $videos = [];
        $usedMode = 'free_feeds';

        if ($apiInfo['key']) {
            $apiVideos = $this->fetchYouTubeApiVideos($apiInfo['key'], $keyword, $region, $format);
            if (!empty($apiVideos)) {
                $videos = $apiVideos;
                $usedMode = $apiInfo['source'];
            }
        }

        // 4. استخراج الكلمات المفتاحية القوية من النتائج والاقتراحات (N-Gram Algorithm)
        $powerKeywords = $this->extractPowerKeywords($keyword, $videos, $suggestions);

        // 5. توليد أفكار وهوكات وسكربتات جاهزة بالقواعد الهندسية (بدون AI)
        $ideas = $this->generateRuleBasedIdeas($keyword, $powerKeywords, $suggestions, $format);

        // 6. تلخيص الأرقام
        $avgViews = !empty($videos) ? (int) round(collect($videos)->avg('views')) : 0;
        $avgEngagement = !empty($videos) ? round(collect($videos)->avg('engagement_rate'), 2) : 0;
        $topOutlier = !empty($videos) ? collect($videos)->sortByDesc('opportunity_score')->first() : null;

        $payload = [
            'keyword' => $keyword,
            'region' => $region,
            'mode' => $usedMode,
            'has_api_key' => $apiInfo['key'] !== null,
            'stats' => [
                'videos_analyzed' => count($videos),
                'avg_views' => $avgViews,
                'avg_engagement' => $avgEngagement,
                'top_opportunity_score' => $topOutlier['opportunity_score'] ?? 0,
            ],
            'suggestions' => $suggestions,
            'power_keywords' => $powerKeywords,
            'videos' => $videos,
            'ideas' => $ideas,
            'trends' => array_slice($googleTrends, 0, 8),
        ];

        if (config('intelligence.v2_opportunity_enabled')) {
            $planner = app(ContentStrategyPlanner::class);
            $v2 = $planner->buildStrategyBriefs(
                $user,
                $keyword,
                $powerKeywords,
                $suggestions,
                $googleTrends,
                $videos,
                $format,
                $this
            );
            $payload['opportunity'] = $v2['opportunity'];
            $payload['strategy_briefs'] = $v2['strategy_briefs'];
            $payload['filtered_duplicates_count'] = $v2['filtered_duplicates_count'];
        }

        return $payload;
    }

    /**
     * فحص وتحليل أي قناة يوتيوب (يدعم API v3 أو RSS المجاني لـ Channel ID)
     */
    public function analyzeChannel(?User $user, string $channelInput): array
    {
        $channelInput = trim($channelInput);
        $apiInfo = $this->resolveApiKey($user);

        $identifier = $this->parseSafeYouTubeChannelInput($channelInput);
        if (!$identifier) {
            throw new \InvalidArgumentException('من فضلك أدخل رابط قناة يوتيوب صحيح أو @handle أو معرّف القناة (UC...)');
        }

        // إذا توفّر API Key نجيب الإحصائيات الكاملة للقناة + آخر الفيديوهات
        if ($apiInfo['key']) {
            $cacheKey = 'yt_channel_v3_' . md5($identifier['type'] . ':' . $identifier['value'] . ':' . $apiInfo['source']);
            $result = Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($apiInfo, $identifier) {
                return $this->fetchChannelViaApiV3($apiInfo['key'], $identifier);
            });

            if ($result) {
                $result['mode'] = $apiInfo['source'];
                return $result;
            }
        }

        // الوضع المجاني (بدون API Key): لو معانا UC... ID أو نقدر نطلع Channel ID من صفحة يوتيوب
        $channelId = $identifier['type'] === 'id'
            ? $identifier['value']
            : $this->resolveChannelIdFromPublicPage($identifier);

        if ($channelId) {
            $rssData = $this->fetchChannelViaPublicRss($channelId);
            if ($rssData) {
                $rssData['mode'] = 'free_rss';
                return $rssData;
            }
        }

        throw new \RuntimeException('تعذر سحب بيانات القناة حالياً. تأكد من الرابط أو أضف YouTube API Key المجاني في حسابي للحصول على إحصائيات كاملة.');
    }

    /**
     * تحويل فكرة محتوى مباشرة إلى هدف ذكي بخطوات الإنتاج في VANTA
     */
    public function convertIdeaToGoal(User $user, array $payload): Goal
    {
        return DB::transaction(function () use ($user, $payload) {
            $format = $payload['format'] ?? 'long';
            $totalHours = $format === 'shorts' ? 2 : 5;
            $deadline = Carbon::today()->addDays(4)->toDateString();

            $goal = Goal::create([
                'user_id' => $user->id,
                'title' => 'إنتاج: ' . mb_substr($payload['title'], 0, 180),
                'domain' => 'content',
                'total_hours' => $totalHours,
                'daily_minutes' => $format === 'shorts' ? 30 : 60,
                'start_date' => Carbon::today()->toDateString(),
                'deadline' => $deadline,
                'status' => 'active',
            ]);

            $productionSteps = [
                ['title' => "كتابة الهوك والسكريبت — {$payload['title']}", 'minutes' => 30, 'day' => 0],
                ['title' => "تجهيز اللقطات والتصوير / التسجيل — {$payload['title']}", 'minutes' => 45, 'day' => 1],
                ['title' => "المونتاج وإضافة المؤثرات — {$payload['title']}", 'minutes' => 60, 'day' => 2],
                ['title' => "تصميم الصورة المصغرة (Thumbnail) والنشر — {$payload['title']}", 'minutes' => 30, 'day' => 3],
                ['title' => "تحليل أول 24 ساعة وتعديل العنوان لو لزم — {$payload['title']}", 'minutes' => 15, 'day' => 4],
            ];

            foreach ($productionSteps as $step) {
                GoalTask::create([
                    'goal_id' => $goal->id,
                    'user_id' => $user->id,
                    'title' => $step['title'],
                    'duration_minutes' => $step['minutes'],
                    'scheduled_date' => Carbon::today()->addDays($step['day'])->toDateString(),
                    'status' => 'pending',
                    'xp_earned' => max(15, (int) round($step['minutes'] / 2)),
                ]);
            }

            return $goal->load('tasks');
        });
    }

    /**
     * خوارزمية تقييم قوة العنوان (CTR Score 0 - 100) بدون AI
     */
    public function scoreTitle(string $title): array
    {
        $score = 45; // نقطة البداية
        $reasons = [];
        $len = mb_strlen(trim($title));

        if ($len >= 28 && $len <= 68) {
            $score += 18;
            $reasons[] = 'طول مثالي يظهر كاملاً في الموبايل';
        } elseif ($len > 68) {
            $score += 6;
        }

        if (preg_match('/\d+|٠|١|٢|٣|٤|٥|٦|٧|٨|٩/', $title)) {
            $score += 14;
            $reasons[] = 'يحتوي على أرقام محددة ترفع الفضول';
        }

        if (preg_match('/(إزاي|ازاي|ليه|سر|أخطاء|اخطاء|بدون|مقارنة|أقوى|اقوى|مجاناً|مجانا|حقيقة|تجربة|قبل|تحذير|خطوات|تحدي)/u', $title)) {
            $score += 15;
            $reasons[] = 'يستخدم كلمات محفزة للنقر (Power Words)';
        }

        if (preg_match('/(\?|؟|!|⚡|🔥|🚫)/u', $title)) {
            $score += 8;
        }

        return [
            'score' => min(99, $score),
            'reasons' => $reasons,
        ];
    }

    /**
     * 1. جلب اقتراحات بحث يوتيوب الحية (Autocomplete)
     */
    private function fetchYouTubeAutocomplete(string $keyword): array
    {
        $cacheKey = 'yt_suggest_' . md5(mb_strtolower($keyword));
        return Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($keyword) {
            try {
                $response = Http::timeout(6)->get('https://suggestqueries.google.com/complete/search', [
                    'client' => 'firefox',
                    'ds' => 'yt',
                    'q' => $keyword,
                ]);

                if ($response->successful()) {
                    $json = $response->json();
                    if (is_array($json) && isset($json[1]) && is_array($json[1])) {
                        return array_values(array_slice($json[1], 0, 12));
                    }
                }
            } catch (\Throwable) {
                // fallback silently
            }
            return [];
        });
    }

    /**
     * 2. جلب ترندات جوجل اليومية عبر RSS مجاني
     */
    private function fetchGoogleTrends(string $geo = 'EG'): array
    {
        $geo = preg_match('/^[A-Z]{2}$/', $geo) ? $geo : 'EG';
        $cacheKey = 'gtrends_rss_' . $geo;

        return Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($geo) {
            try {
                $response = Http::timeout(6)
                    ->withHeaders(['User-Agent' => 'VANTA-Studio/1.0'])
                    ->get("https://trends.google.com/trending/rss?geo={$geo}");

                if (!$response->successful()) {
                    return [];
                }

                $xml = @simplexml_load_string($response->body());
                if (!$xml || !isset($xml->channel->item)) {
                    return [];
                }

                $trends = [];
                foreach ($xml->channel->item as $item) {
                    $ns = $item->children('https://trends.google.com/trending/rss');
                    $trends[] = [
                        'title' => (string) $item->title,
                        'traffic' => (string) ($ns->approx_traffic ?? ''),
                        'pub_date' => (string) $item->pubDate,
                    ];
                }
                return array_slice($trends, 0, 12);
            } catch (\Throwable) {
                return [];
            }
        });
    }

    /**
     * 3. سحب بيانات الفيديوهات من YouTube Data API v3 وحساب Outlier & Velocity
     */
    private function fetchYouTubeApiVideos(string $apiKey, string $keyword, string $region, string $format): array
    {
        $cacheKey = 'yt_search_v3_' . md5(mb_strtolower($keyword) . ":{$region}:{$format}");

        return Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($apiKey, $keyword, $region, $format) {
            try {
                $params = [
                    'part' => 'snippet',
                    'q' => $keyword,
                    'type' => 'video',
                    'order' => 'viewCount',
                    'maxResults' => 12,
                    'publishedAfter' => Carbon::now()->subDays(90)->toIso8601String(),
                    'key' => $apiKey,
                ];
                if ($region !== 'GLOBAL') {
                    $params['regionCode'] = $region;
                }
                if ($format === 'shorts') {
                    $params['videoDuration'] = 'short';
                } elseif ($format === 'long') {
                    $params['videoDuration'] = 'medium';
                }

                $searchRes = Http::timeout(8)->get('https://www.googleapis.com/youtube/v3/search', $params);
                if (!$searchRes->successful()) {
                    return [];
                }

                $items = $searchRes->json('items') ?? [];
                $videoIds = collect($items)->pluck('id.videoId')->filter()->values()->all();
                $channelIds = collect($items)->pluck('snippet.channelId')->filter()->unique()->values()->all();

                if (empty($videoIds)) {
                    return [];
                }

                $statsRes = Http::timeout(8)->get('https://www.googleapis.com/youtube/v3/videos', [
                    'part' => 'statistics,snippet,contentDetails',
                    'id' => implode(',', $videoIds),
                    'key' => $apiKey,
                ]);

                $channelsRes = Http::timeout(8)->get('https://www.googleapis.com/youtube/v3/channels', [
                    'part' => 'statistics',
                    'id' => implode(',', $channelIds),
                    'key' => $apiKey,
                ]);

                $subsMap = [];
                foreach ($channelsRes->json('items') ?? [] as $ch) {
                    $subsMap[$ch['id']] = (int) ($ch['statistics']['subscriberCount'] ?? 0);
                }

                $analyzed = [];
                foreach ($statsRes->json('items') ?? [] as $v) {
                    $views = (int) ($v['statistics']['viewCount'] ?? 0);
                    $likes = (int) ($v['statistics']['likeCount'] ?? 0);
                    $comments = (int) ($v['statistics']['commentCount'] ?? 0);
                    $channelId = $v['snippet']['channelId'] ?? '';
                    $subs = max(100, $subsMap[$channelId] ?? 1000);
                    $publishedAt = Carbon::parse($v['snippet']['publishedAt'] ?? Carbon::now());
                    $hoursOld = max(1, $publishedAt->diffInHours(Carbon::now()));

                    // خوارزميات التحليل الرياضي
                    $velocityPerHour = round($views / $hoursOld, 1);
                    $engagementRate = $views > 0 ? round((($likes + ($comments * 2)) / $views) * 100, 2) : 0;
                    $outlierRatio = round($views / $subs, 2);

                    // مؤشر الفرصة (0-100): يجمع بين قوة الـ Outlier والتفاعل وسرعة الانتشار
                    $opportunityScore = (int) min(99, round(
                        min(50, $outlierRatio * 12) +
                        min(25, $engagementRate * 4) +
                        min(25, log10(max(10, $velocityPerHour)) * 8)
                    ));

                    $analyzed[] = [
                        'id' => $v['id'],
                        'title' => $v['snippet']['title'] ?? '',
                        'channel_title' => $v['snippet']['channelTitle'] ?? '',
                        'channel_id' => $channelId,
                        'channel_subs' => $subsMap[$channelId] ?? 0,
                        'thumbnail' => $v['snippet']['thumbnails']['medium']['url'] ?? '',
                        'published_at' => $publishedAt->toDateString(),
                        'views' => $views,
                        'likes' => $likes,
                        'comments' => $comments,
                        'velocity_per_hour' => $velocityPerHour,
                        'engagement_rate' => $engagementRate,
                        'outlier_ratio' => $outlierRatio,
                        'opportunity_score' => max(15, $opportunityScore),
                        'url' => 'https://www.youtube.com/watch?v=' . $v['id'],
                    ];
                }

                usort($analyzed, fn ($a, $b) => $b['opportunity_score'] <=> $a['opportunity_score']);
                return $analyzed;
            } catch (\Throwable) {
                return [];
            }
        });
    }

    /**
     * 4. استخراج الكلمات المفتاحية القوية (Weighted N-Gram Extractor)
     */
    private function extractPowerKeywords(string $baseKeyword, array $videos, array $suggestions): array
    {
        if (config('intelligence.v2_metrics_enabled')) {
            $nlp = $this->topicNlp ?? app(ArabicTopicNlpService::class);

            return $nlp->extractPowerKeywords($baseKeyword, $videos, $suggestions);
        }

        $stopwords = [
            'في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'هذا', 'هذه', 'التي', 'الذي',
            'و', 'أو', 'او', 'ما', 'لا', 'لم', 'لن', 'كل', 'بعد', 'قبل', 'كيف', 'لماذا',
            'the', 'and', 'for', 'with', 'how', 'to', 'in', 'of', 'a', 'is', 'on', 'you',
        ];
        $baseWords = preg_split('/\s+/u', mb_strtolower($baseKeyword)) ?: [];
        $weights = [];

        foreach ($suggestions as $idx => $s) {
            $tokens = preg_split('/[\s\-\|\:\!\؟\?\/,]+/u', mb_strtolower($s)) ?: [];
            foreach ($tokens as $tok) {
                $tok = trim($tok);
                if (mb_strlen($tok) < 3 || in_array($tok, $stopwords) || in_array($tok, $baseWords)) {
                    continue;
                }
                $weights[$tok] = ($weights[$tok] ?? 0) + (15 - $idx);
            }
        }

        foreach ($videos as $v) {
            $tokens = preg_split('/[\s\-\|\:\!\؟\?\/,]+/u', mb_strtolower($v['title'] ?? '')) ?: [];
            $boost = max(5, min(40, (int) ($v['opportunity_score'] ?? 20) / 2));
            foreach ($tokens as $tok) {
                $tok = trim($tok);
                if (mb_strlen($tok) < 3 || in_array($tok, $stopwords) || in_array($tok, $baseWords)) {
                    continue;
                }
                $weights[$tok] = ($weights[$tok] ?? 0) + $boost;
            }
        }

        arsort($weights);
        return array_slice(array_keys($weights), 0, 10);
    }

    /**
     * 5. توليد أفكار وهوكات وسكربتات جاهزة بالقواعد الهندسية (Zero AI Cost)
     */
    private function generateRuleBasedIdeas(
        string $keyword,
        array $powerKeywords,
        array $suggestions,
        string $format
    ): array {
        $kw1 = $powerKeywords[0] ?? '2026';
        $kw2 = $powerKeywords[1] ?? 'الاحتراف';
        $sugg1 = $suggestions[0] ?? "{$keyword} للمبتدئين";
        $sugg2 = $suggestions[1] ?? "أفضل طريقة في {$keyword}";
        $durationTip = $format === 'shorts'
            ? 'مدة مقترحة: 35–55 ثانية (Shorts / Reels / TikTok)'
            : 'مدة مقترحة: 6–10 دقائق (YouTube فيديو رئيسي + قص 2 Shorts منه)';

        $year = Carbon::now()->year;

        $templates = [
            [
                'framework' => 'الفجوة المعرفية (Curiosity Gap)',
                'title' => "ليه 90% من الناس بتفشل في {$keyword}؟ (الحل في 3 خطوات)",
                'hook' => "لو بتحاول تبدأ في {$keyword} ومفيش نتيجة، فغالباً بتعمل الغلطة دي من غير ما تاخد بالك...",
                'outline' => [
                    '0:00 - 0:15: اكسر الاعتقاد الشائع واعرض النتيجة المتوقعة',
                    '0:15 - 1:30: اشرح الغلطة رقم 1 اللي بتضيع المجهود',
                    "1:30 - 3:30: قدّم البديل العملي المرتبط بـ «{$kw1}»",
                    'النهاية: اطلب من المشاهد يكتب تجربته في التعليقات',
                ],
            ],
            [
                'framework' => 'تجربة بأرقام حقيقية (Case Study)',
                'title' => "جربت {$keyword} لمدة 30 يوم — النتيجة والأرقام الحقيقية!",
                'hook' => "الكل بيتكلم نظري عن {$keyword}، النهاردة هوريك على الشاشة إيه اللي حصل معايا بالأرقام بعد شهر كامل...",
                'outline' => [
                    'أول 10 ثواني: اعرض النتيجة النهائية (قبل وبعد)',
                    'الأسبوع الأول: البداية والتحديات الحقيقية',
                    "نقطة التحول: إزاي «{$kw2}» فرق في النتيجة",
                    'الخلاصة: هل الموضوع يستاهل وقتك فعلاً؟',
                ],
            ],
            [
                'framework' => 'الطريقة المختصرة (Speed & Zero Cost)',
                'title' => "إزاي تبدأ في {$keyword} من الصفر في {$year} (بدون خبرة)",
                'hook' => "تقدر تبدأ في {$keyword} النهاردة في أقل من 15 دقيقة ومن غير ما تصرف جنيه واحد، ركز معايا في الخطوة الجاية...",
                'outline' => [
                    'الهوك: اذكر إن الطريقة مجانية وسريعة',
                    'الخطوة 1: تجهيز الأدوات الأساسية',
                    "الخطوة 2: التطبيق المباشر على «{$sugg1}»",
                    'الخطوة 3: أسرع طريقة تتجنب بيها أخطاء البداية',
                ],
            ],
            [
                'framework' => 'قائمة التحذير (Warning & Mistakes)',
                'title' => "5 أخطاء بتدمر مستقبلك في {$keyword} — وقفها فوراً!",
                'hook' => "الخطأ رقم 3 لوحده كفيل يضيع تعب شهور في {$keyword}، شوف الفيديو قبل ما تكمل...",
                'outline' => [
                    'مقدمة سريعة: تشويق للخطأ رقم 3',
                    'الأخطاء 1 و 2: الأخطاء الشائعة للمبتدئين',
                    'الخطأ 3 (المحوري): اشرحه بمثال عملي واضح',
                    'الأخطاء 4 و 5 + خطة التصحيح الفوري',
                ],
            ],
            [
                'framework' => 'الرد على بحث الجمهور (Search Demand)',
                'title' => "السر الحقيقي وراء «{$sugg2}» — دليل عملي شامل",
                'hook' => "ده أكتر سؤال الناس بتبحث عنه دلوقتي بخصوص {$keyword}، ودي الإجابة العملية اللي محدش بيقولهالك...",
                'outline' => [
                    'الربط المباشر بسؤال البحث الحقيقي للجمهور',
                    "شرح المحور الأساسي: {$kw1} وتأثيره المباشر",
                    'تطبيق عملي خطوة بخطوة',
                    'توجيه لمشاهدة الفيديو القادم أو حفظ المنشور',
                ],
            ],
            [
                'framework' => 'المقارنة الحاسمة (Versus)',
                'title' => "{$keyword}: الطريقة القديمة vs الطريقة الذكية في {$year}",
                'hook' => "لو لسه شغال بالطريقة التقليدية في {$keyword}، فأنت بتبذل مجهود مضاعف على الفاضي...",
                'outline' => [
                    'مقارنة بصرية سريعة بين الأسلوبين',
                    'عيوب الطريقة القديمة بالأمثلة',
                    'مميزات الطريقة الجديدة وسرعتها',
                    'تحدي للمشاهد يجربها النهاردة',
                ],
            ],
        ];

        $ideas = [];
        foreach ($templates as $idx => $tpl) {
            $ctr = $this->scoreTitle($tpl['title']);
            $ideas[] = [
                'id' => $idx + 1,
                'framework' => $tpl['framework'],
                'title' => $tpl['title'],
                'hook' => $tpl['hook'],
                'outline' => $tpl['outline'],
                'ctr_score' => $ctr['score'],
                'ctr_reasons' => $ctr['reasons'],
                'platform_tip' => $durationTip,
                'format' => $format === 'shorts' ? 'shorts' : 'long',
            ];
        }

        usort($ideas, fn ($a, $b) => $b['ctr_score'] <=> $a['ctr_score']);
        return $ideas;
    }

    /**
     * التحقق الصارم من رابط/معرف القناة لمنع ثغرات SSRF
     */
    private function parseSafeYouTubeChannelInput(string $input): ?array
    {
        // 1. Channel ID مباشر: UC...
        if (preg_match('/^UC[a-zA-Z0-9_-]{20,24}$/', $input)) {
            return ['type' => 'id', 'value' => $input];
        }

        // 2. Handle مباشر: @username
        if (preg_match('/^@[a-zA-Z0-9_.-]{3,40}$/', $input)) {
            return ['type' => 'handle', 'value' => $input];
        }

        // 3. رابط يوتيوب رسمي فقط
        if (filter_var($input, FILTER_VALIDATE_URL)) {
            $parts = parse_url($input);
            $host = strtolower($parts['host'] ?? '');
            if (!in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com'])) {
                return null;
            }
            $path = $parts['path'] ?? '';
            if (preg_match('#^/channel/(UC[a-zA-Z0-9_-]{20,24})#', $path, $m)) {
                return ['type' => 'id', 'value' => $m[1]];
            }
            if (preg_match('#^/(@[a-zA-Z0-9_.-]{3,40})#', $path, $m)) {
                return ['type' => 'handle', 'value' => $m[1]];
            }
        }

        return null;
    }

    private function fetchChannelViaApiV3(string $apiKey, array $identifier): ?array
    {
        $query = ['part' => 'snippet,statistics,contentDetails', 'key' => $apiKey];
        if ($identifier['type'] === 'id') {
            $query['id'] = $identifier['value'];
        } else {
            $query['forHandle'] = ltrim($identifier['value'], '@');
        }

        try {
            $chRes = Http::timeout(8)->get('https://www.googleapis.com/youtube/v3/channels', $query);
        } catch (\Illuminate\Http\Client\ConnectionException $e) {
            $safeMsg = preg_replace('/([?&]key=)[^&\s"\')]+/i', '$1[REDACTED]', $e->getMessage()) ?? 'connection error';
            throw new \RuntimeException('تعذر الاتصال بواجهة YouTube API: ' . $safeMsg, 503);
        }
        $channel = $chRes->json('items.0');
        if (!$channel) {
            return null;
        }

        $channelId = $channel['id'];
        $subs = (int) ($channel['statistics']['subscriberCount'] ?? 0);
        $totalViews = (int) ($channel['statistics']['viewCount'] ?? 0);
        $videoCount = (int) ($channel['statistics']['videoCount'] ?? 0);

        $uploadsPlaylist = $channel['contentDetails']['relatedPlaylists']['uploads'] ?? null;
        $videos = [];

        if ($uploadsPlaylist) {
            try {
                $plRes = Http::timeout(8)->get('https://www.googleapis.com/youtube/v3/playlistItems', [
                    'part'       => 'snippet',
                    'playlistId' => $uploadsPlaylist,
                    'maxResults' => 30,
                    'key'        => $apiKey,
                ]);
                $vIds = collect($plRes->json('items') ?? [])->pluck('snippet.resourceId.videoId')->filter()->all();
                if (!empty($vIds)) {
                    $vRes = Http::timeout(8)->get('https://www.googleapis.com/youtube/v3/videos', [
                        'part' => 'statistics,snippet,contentDetails',
                        'id'   => implode(',', $vIds),
                        'key'  => $apiKey,
                    ]);
                } else {
                    $vRes = null;
                }
            } catch (\Illuminate\Http\Client\ConnectionException $e) {
                $safeMsg = preg_replace('/([?&]key=)[^&\s"\')]+/i', '$1[REDACTED]', $e->getMessage()) ?? 'connection error';
                throw new \RuntimeException('تعذر جلب فيديوهات القناة من YouTube API: ' . $safeMsg, 503);
            }
            if ($vRes) {
                foreach ($vRes->json('items') ?? [] as $v) {
                    $views = (int) ($v['statistics']['viewCount'] ?? 0);
                    $likes = (int) ($v['statistics']['likeCount'] ?? 0);
                    $comments = (int) ($v['statistics']['commentCount'] ?? 0);
                    $publishedAt = Carbon::parse($v['snippet']['publishedAt'])->utc();
                    $durationIso = $v['contentDetails']['duration'] ?? '';
                    $durationSec = $this->parseIsoDurationSeconds($durationIso);
                    $ageHours = round(max(0, (Carbon::now('UTC')->getTimestamp() - $publishedAt->getTimestamp()) / 3600.0), 2);

                    $videos[] = [
                        'id' => $v['id'],
                        'title' => $v['snippet']['title'] ?? '',
                        'thumbnail' => $v['snippet']['thumbnails']['medium']['url'] ?? '',
                        'published_at' => $publishedAt->toDateString(),
                        'published_at_iso' => $publishedAt->toIso8601String(),
                        'age_hours' => $ageHours,
                        'published_hour' => $publishedAt->hour,
                        'duration_seconds' => $durationSec,
                        'views' => $views,
                        'likes' => $likes,
                        'comments' => $comments,
                        'engagement_rate' => $views > 0 ? round((($likes + $comments * 2) / $views) * 100, 2) : 0,
                        'outlier_ratio' => round($views / max(100, $subs), 2),
                        'url' => 'https://www.youtube.com/watch?v=' . $v['id'],
                    ];
                }
            }
        }

        $avgViewsLast10 = !empty($videos) ? (int) round(collect($videos)->take(10)->avg('views')) : 0;

        return [
            'channel' => [
                'id' => $channelId,
                'title' => $channel['snippet']['title'] ?? '',
                'thumbnail' => $channel['snippet']['thumbnails']['medium']['url'] ?? '',
                'subscribers' => $subs,
                'total_views' => $totalViews,
                'video_count' => $videoCount,
                'avg_recent_views' => $avgViewsLast10,
            ],
            'videos' => $videos,
        ];
    }

    private function resolveChannelIdFromPublicPage(array $identifier): ?string
    {
        if ($identifier['type'] === 'id') {
            return $identifier['value'];
        }
        $cacheKey = 'yt_handle_id_' . md5($identifier['value']);
        return Cache::remember($cacheKey, 86400, function () use ($identifier) {
            try {
                $url = 'https://www.youtube.com/' . ltrim($identifier['value'], '/');
                $res = Http::timeout(6)->withHeaders(['User-Agent' => 'Mozilla/5.0'])->get($url);
                if ($res->successful() && preg_match('/"externalId":"(UC[a-zA-Z0-9_-]{20,24})"/', $res->body(), $m)) {
                    return $m[1];
                }
            } catch (\Throwable) {
                return null;
            }
            return null;
        });
    }

    private function fetchChannelViaPublicRss(string $channelId): ?array
    {
        $cacheKey = 'yt_rss_' . $channelId;
        return Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($channelId) {
            try {
                $res = Http::timeout(6)->get("https://www.youtube.com/feeds/videos.xml?channel_id={$channelId}");
                if (!$res->successful()) {
                    return null;
                }
                $xml = @simplexml_load_string($res->body());
                if (!$xml) {
                    return null;
                }

                $videos = [];
                foreach ($xml->entry as $entry) {
                    $ytNs = $entry->children('http://www.youtube.com/xml/schemas/2015');
                    $mediaNs = $entry->children('http://search.yahoo.com/mrss/');
                    $stats = $mediaNs->group->community->statistics ?? null;
                    $views = $stats ? (int) $stats->attributes()['views'] : 0;
                    $vId = (string) ($ytNs->videoId ?? '');
                    $thumb = $mediaNs->group->thumbnail ? (string) $mediaNs->group->thumbnail->attributes()['url'] : '';

                    $pubDt = Carbon::parse((string) $entry->published)->utc();
                    $videos[] = [
                        'id' => $vId,
                        'title' => (string) $entry->title,
                        'thumbnail' => $thumb,
                        'published_at' => $pubDt->toDateString(),
                        'published_at_iso' => $pubDt->toIso8601String(),
                        'age_hours' => round(max(0, (Carbon::now('UTC')->getTimestamp() - $pubDt->getTimestamp()) / 3600.0), 2),
                        'views' => $views,
                        'likes' => 0,
                        'comments' => 0,
                        'engagement_rate' => 0,
                        'outlier_ratio' => 0,
                        'url' => 'https://www.youtube.com/watch?v=' . $vId,
                    ];
                }

                $avgViews = !empty($videos) ? (int) round(collect($videos)->take(10)->avg('views')) : 0;

                return [
                    'channel' => [
                        'id' => $channelId,
                        'title' => (string) ($xml->title ?? 'قناة يوتيوب'),
                        'thumbnail' => $videos[0]['thumbnail'] ?? '',
                        'subscribers' => null,
                        'total_views' => null,
                        'video_count' => count($videos),
                        'avg_recent_views' => $avgViews,
                    ],
                    'videos' => array_slice($videos, 0, 15),
                ];
            } catch (\Throwable) {
                return null;
            }
        });
    }

    /**
     * تحويل صيغة مدة يوتيوب (ISO 8601 مثل PT5M30S) إلى ثوانٍ
     */
    private function parseIsoDurationSeconds(string $iso): int
    {
        if (empty($iso)) {
            return 0;
        }
        if (preg_match('/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/', $iso, $m)) {
            $h = (int) ($m[1] ?? 0);
            $min = (int) ($m[2] ?? 0);
            $s = (int) ($m[3] ?? 0);
            return ($h * 3600) + ($min * 60) + $s;
        }
        return 0;
    }
}
