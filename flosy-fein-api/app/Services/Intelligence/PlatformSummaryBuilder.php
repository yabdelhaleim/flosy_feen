<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use Carbon\Carbon;

/**
 * Builds rich, deterministic, platform-specific analytics & algorithm summaries
 * from synced owned ContentItems and their latest ContentMetricSnapshots.
 * Invariant: NEVER mixes raw view definitions across platforms.
 */
class PlatformSummaryBuilder
{
    public const DAY_NAMES_AR = [
        0 => 'الأحد',
        1 => 'الاثنين',
        2 => 'الثلاثاء',
        3 => 'الأربعاء',
        4 => 'الخميس',
        5 => 'الجمعة',
        6 => 'السبت',
    ];

    public const HOUR_WINDOWS_AR = [
        0 => 'الفجر (12ص–6ص)',
        1 => 'الصباح (6ص–12م)',
        2 => 'الظهر/العصر (12م–6م)',
        3 => 'المساء (6م–12ص)',
    ];

    /**
     * @return array<string, mixed>
     */
    public function build(int $userId, string $platform): array
    {
        $items = ContentItem::where('user_id', $userId)
            ->where('platform', $platform)
            ->where('ownership_scope', 'owned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $itemIds = $items->pluck('id')->all();
        $latestSnapshots = $this->loadLatestMetricsByItem($itemIds);

        $enriched = [];
        $totalViews = 0;
        $totalLikes = 0;
        $totalComments = 0;
        $totalShares = 0;
        $totalSaves = 0;
        $totalReach = 0;
        $viewsCount = 0;

        $formatBuckets = [];
        $timingBuckets = [];

        foreach ($items as $item) {
            $snap = $latestSnapshots[$item->id] ?? null;
            $views = $item->latest_views !== null ? (int) $item->latest_views : ($snap['views'] ?? null);
            $likes = $item->latest_likes !== null ? (int) $item->latest_likes : ($snap['likes'] ?? null);
            $comments = $item->latest_comments !== null ? (int) $item->latest_comments : ($snap['comments'] ?? null);
            $shares = $snap['shares'] ?? null;
            $saves = $snap['saves'] ?? null;
            $reach = $snap['unique_reach'] ?? null;
            $ctr = $snap['ctr'] ?? null;
            $avgWatchSec = $snap['avg_watch_sec'] ?? null;

            if ($views !== null) {
                $totalViews += $views;
                $viewsCount++;
            }
            if ($likes !== null) {
                $totalLikes += $likes;
            }
            if ($comments !== null) {
                $totalComments += $comments;
            }
            if ($shares !== null) {
                $totalShares += $shares;
            }
            if ($saves !== null) {
                $totalSaves += $saves;
            }
            if ($reach !== null) {
                $totalReach += $reach;
            }

            $interactions = (int) ($likes ?? 0) + (int) ($comments ?? 0) + (int) ($shares ?? 0) + (int) ($saves ?? 0);
            $itemEngRate = ($views !== null && $views > 0) ? round(($interactions / $views) * 100, 2) : null;

            $row = [
                'id'              => $item->id,
                'title'           => $item->title_or_caption,
                'url'             => $item->url,
                'format'          => $item->format,
                'views'           => $views,
                'likes'           => $likes,
                'comments'        => $comments,
                'shares'          => $shares,
                'saves'           => $saves,
                'unique_reach'    => $reach,
                'ctr'             => $ctr,
                'avg_watch_sec'   => $avgWatchSec,
                'engagement_rate' => $itemEngRate,
                'published_at'    => $item->published_at?->toIso8601String(),
            ];
            $enriched[] = $row;

            if ($views !== null) {
                $fmt = (string) ($item->format ?: 'unknown');
                $formatBuckets[$fmt]['views'][] = $views;
                $formatBuckets[$fmt]['interactions'][] = $interactions;
                $formatBuckets[$fmt]['count'] = ($formatBuckets[$fmt]['count'] ?? 0) + 1;

                if ($item->published_at !== null) {
                    $pub = Carbon::instance($item->published_at)->utc();
                    $day = (int) $pub->dayOfWeek;
                    $block = intdiv((int) $pub->hour, 6);
                    $key = "{$day}:{$block}";
                    $timingBuckets[$key]['day'] = $day;
                    $timingBuckets[$key]['block'] = $block;
                    $timingBuckets[$key]['views'][] = $views;
                }
            }
        }

        // Format breakdown sorted by average views descending
        $formatBreakdown = [];
        foreach ($formatBuckets as $fmt => $data) {
            $count = (int) $data['count'];
            $sumViews = array_sum($data['views']);
            $sumInter = array_sum($data['interactions']);
            $avgV = $count > 0 ? round($sumViews / $count) : 0;
            $engR = $sumViews > 0 ? round(($sumInter / $sumViews) * 100, 2) : null;
            $formatBreakdown[] = [
                'format'          => $fmt,
                'count'           => $count,
                'avg_views'       => (int) $avgV,
                'total_views'     => (int) $sumViews,
                'engagement_rate' => $engR,
            ];
        }
        usort($formatBreakdown, fn ($a, $b) => $b['avg_views'] <=> $a['avg_views']);

        // Exploratory observational best timing (requires >= 3 dated items with views)
        $postingInsights = $this->buildPostingInsights($timingBuckets, $viewsCount);

        // Top & weak performers across the FULL catalog (not just latest 5!)
        $withViews = array_values(array_filter($enriched, fn ($r) => $r['views'] !== null && $r['views'] > 0));
        usort($withViews, fn ($a, $b) => $b['views'] <=> $a['views']);
        $topItems = array_slice($withViews, 0, 3);
        $weakItems = count($withViews) >= 3 ? array_slice(array_reverse($withViews), 0, 2) : [];

        $totalInteractions = $totalLikes + $totalComments + $totalShares + $totalSaves;
        $avgViews = $viewsCount > 0 ? (int) round($totalViews / $viewsCount) : null;
        $engagementRate = $totalViews > 0 ? round(($totalInteractions / $totalViews) * 100, 2) : null;
        $saveRate = $totalViews > 0 ? round(($totalSaves / $totalViews) * 100, 2) : null;
        $shareRate = $totalViews > 0 ? round(($totalShares / $totalViews) * 100, 2) : null;
        $discussionRate = $totalViews > 0 ? round(($totalComments / $totalViews) * 100, 2) : null;

        $algorithmDiagnosis = $this->diagnoseAlgorithm(
            $platform,
            $items->count(),
            $totalViews,
            $totalLikes,
            $totalComments,
            $totalShares,
            $totalSaves,
            $engagementRate,
            $saveRate,
            $shareRate,
            $formatBreakdown,
            $topItems
        );

        return [
            'platform'           => $platform,
            'items_count'        => $items->count(),
            'views_count'        => $viewsCount,
            'total_views'        => $totalViews,
            'avg_views'          => $avgViews,
            'total_likes'        => $totalLikes,
            'total_comments'     => $totalComments,
            'total_shares'       => $totalShares,
            'total_saves'        => $totalSaves,
            'total_reach'        => $totalReach,
            'engagement_rate'    => $engagementRate,
            'save_rate'          => $saveRate,
            'share_rate'         => $shareRate,
            'discussion_rate'    => $discussionRate,
            'format_breakdown'   => $formatBreakdown,
            'posting_insights'   => $postingInsights,
            'top_items'          => $topItems,
            'weak_items'         => $weakItems,
            'recent_items'       => array_slice($enriched, 0, 10),
            'algorithm_signals'  => $algorithmDiagnosis,
        ];
    }

    /**
     * @param  int[]  $itemIds
     * @return array<int, array<string, mixed>>
     */
    private function loadLatestMetricsByItem(array $itemIds): array
    {
        if (empty($itemIds)) {
            return [];
        }

        $snaps = ContentMetricSnapshot::whereIn('content_item_id', $itemIds)
            ->orderByDesc('captured_at')
            ->orderByDesc('id')
            ->get();

        $out = [];
        foreach ($snaps as $s) {
            $id = (int) $s->content_item_id;
            if (!isset($out[$id])) {
                $out[$id] = [
                    'views'         => $s->views,
                    'likes'         => $s->likes,
                    'comments'      => $s->comments,
                    'shares'        => $s->shares,
                    'saves'         => $s->saves,
                    'unique_reach'  => $s->unique_reach,
                    'ctr'           => $s->ctr,
                    'avg_watch_sec' => $s->avg_watch_sec,
                ];
                continue;
            }
            // Backfill any null metric from an older snapshot for complete picture (e.g. Reporting API CTR + Data API views)
            foreach (['views', 'likes', 'comments', 'shares', 'saves', 'unique_reach', 'ctr', 'avg_watch_sec'] as $field) {
                if ($out[$id][$field] === null && $s->{$field} !== null) {
                    $out[$id][$field] = $s->{$field};
                }
            }
        }

        return $out;
    }

    /**
     * @param  array<string, array{day: int, block: int, views: int[]}>  $buckets
     * @return ?array<string, mixed>
     */
    private function buildPostingInsights(array $buckets, int $sampleSize): ?array
    {
        if ($sampleSize < 3 || empty($buckets)) {
            return null;
        }

        $best = null;
        foreach ($buckets as $key => $b) {
            $avg = array_sum($b['views']) / max(1, count($b['views']));
            if ($best === null || $avg > $best['avg_views']) {
                $best = [
                    'window_key' => $key,
                    'day_ar'     => self::DAY_NAMES_AR[$b['day']] ?? '',
                    'block_ar'   => self::HOUR_WINDOWS_AR[$b['block']] ?? '',
                    'avg_views'  => (int) round($avg),
                    'sample'     => count($b['views']),
                ];
            }
        }

        if ($best === null) {
            return null;
        }

        return [
            'best_window' => $best,
            'sample_size' => $sampleSize,
            'confidence'  => $sampleSize >= 20 ? 'high' : ($sampleSize >= 8 ? 'medium' : 'low'),
            'is_early'    => $sampleSize < 20,
        ];
    }

    /**
     * Deterministic platform-specific diagnostic based on real synced numbers.
     *
     * @param  array<int, array<string, mixed>>  $formatBreakdown
     * @param  array<int, array<string, mixed>>  $topItems
     * @return array<string, mixed>
     */
    private function diagnoseAlgorithm(
        string $platform,
        int $itemsCount,
        int $totalViews,
        int $totalLikes,
        int $totalComments,
        int $totalShares,
        int $totalSaves,
        ?float $engRate,
        ?float $saveRate,
        ?float $shareRate,
        array $formatBreakdown,
        array $topItems
    ): array {
        if ($itemsCount === 0) {
            return [
                'status'     => 'empty',
                'headline'   => 'لسه مفيش منشورات متسحبة',
                'action_tip' => 'اضغط «تحديث» عشان نسحب أرقامك الحقيقية ونحلل خوارزمية المنصة.',
            ];
        }

        $topTitle = (string) ($topItems[0]['title'] ?? '');

        if ($platform === 'instagram') {
            if ($totalViews > 0 && $totalSaves === 0 && $totalShares === 0) {
                return [
                    'status'     => 'attention',
                    'headline'   => 'الحفظ والمشاركة هما مفتاح انتشارك في إنستجرام',
                    'action_tip' => 'أرقام الحفظ والمشاركة ضعيفة أو لسه مش ظاهرة — جرّب محتوى تعليمي أو قوائم سريعة تتطلب «احفظ البوست» أو «ابعته لصاحبك».',
                ];
            }
            if ($saveRate !== null && $saveRate >= 1.5) {
                return [
                    'status'     => 'strong',
                    'headline'   => 'نسبة الحفظ عندك ممتازة — الخوارزمية بتحب النوع ده!',
                    'action_tip' => "استمر في نفس نمط «{$this->shortSnippet($topTitle)}» وركز على أول ثانية في الريلز لرفع الوصول.",
                ];
            }
            if ($engRate !== null && $engRate < 2.5) {
                return [
                    'status'     => 'attention',
                    'headline'   => 'التفاعل محتاج دفعة في أول ساعة',
                    'action_tip' => 'اختم الريلز بسؤال واضح أو اطلب حفظ البوست للرجوع له، وراقب أنهي شكل (ريلز / كاروسيل) بيجيب أعلى وصول.',
                ];
            }
        }

        if ($platform === 'facebook') {
            if ($totalComments === 0) {
                return [
                    'status'     => 'attention',
                    'headline'   => 'النقاش والتعليقات صفر في آخر المنشورات',
                    'action_tip' => 'خوارزمية فيسبوك بتضاعف وصول البوست اللي فيه تعليقات — اختم كل بوست أو فيديو بسؤال رأي سهل يترد عليه في كلمتين.',
                ];
            }
            if ($totalShares === 0 && $totalViews >= 100) {
                return [
                    'status'     => 'attention',
                    'headline'   => 'المشاهدات موجودة بس المشاركات قليلة',
                    'action_tip' => 'حوّل المعلومة لصيغة قابلة للمشاركة (قصة سريعة، تحذير عملي، أو مقارنة) عشان الناس تشاركها على صفحاتها.',
                ];
            }
            if ($shareRate !== null && $shareRate >= 1.0) {
                return [
                    'status'     => 'strong',
                    'headline'   => 'معدل المشاركة ممتاز على فيسبوك!',
                    'action_tip' => "كرّر نفس فكرة «{$this->shortSnippet($topTitle)}» وحاول تنشرها في نفس اليوم اللي جابلك أعلى وصول.",
                ];
            }
        }

        if ($platform === 'youtube') {
            if ($engRate !== null && $engRate >= 5.0) {
                return [
                    'status'     => 'strong',
                    'headline'   => 'تفاعل المشاهدين مع فيديوهاتك قوي جداً',
                    'action_tip' => 'ركّز دلوقتي على تقوية العناوين والصور المصغّرة عشان تاخد نسبة نقر أعلى وتضاعف المشاهدات.',
                ];
            }
        }

        $bestFmt = $formatBreakdown[0]['format'] ?? null;
        if ($bestFmt && $bestFmt !== 'unknown' && count($formatBreakdown) >= 2) {
            return [
                'status'     => 'good',
                'headline'   => 'عندك شكل محتوى متفوق بوضوح على الباقي',
                'action_tip' => 'ركّز 70% من نشر الأسبوع الجاي على الشكل الأعلى في متوسط المشاهدات، وجرّب عنوان أقوى لباقي المنشورات.',
            ];
        }

        return [
            'status'     => 'good',
            'headline'   => 'البيانات بدأت تتجمع بشكل كويس',
            'action_tip' => $topTitle
                ? "استثمر موضوع «{$this->shortSnippet($topTitle)}» في فكرة جديدة وجرّب تطور أضعف منشور في غرفة فيديو."
                : 'استمر في النشر والتحديث لحد ما تظهرلك أنماط التوقيت والشكل الأنجح.',
        ];
    }

    private function shortSnippet(string $title): string
    {
        $clean = trim(preg_replace('/\s+/u', ' ', $title) ?? '');
        return mb_strlen($clean) > 36 ? mb_substr($clean, 0, 36) . '...' : $clean;
    }
}
