<?php

namespace App\Services\Intelligence;

use App\Models\BrandVerticalTaxonomy;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\CreatorBrandFitReport;

/**
 * Brand Fit Commercial Intelligence Engine (Phase 8).
 * Evaluates creator commercial readiness and industry compatibility using P25 stable lower-bound reach.
 * Strictly separated from active paid advertising offers (is_active_paid_offer is ALWAYS false).
 */
class BrandFitScoringService
{
    public const NON_OFFER_DISCLAIMER = 'تقييم الجاهزية التجارية يوضح ملاءمة محتواك للقطاعات فقط، ولا يمثل عرض إعلاني مدفوع نشط حالياً.';

    public function __construct(protected ArabicTopicNlpService $nlp)
    {
    }

    public function ensureDefaultTaxonomies(): void
    {
        if (BrandVerticalTaxonomy::count() > 0) {
            return;
        }

        $defaults = [
            [
                'slug'                   => 'tech_saas',
                'name_ar'                => 'التقنية والبرمجيات (SaaS & Tools)',
                'name_en'                => 'Tech & SaaS',
                'keywords_json'          => ['برمجة', 'تطبيقات', 'ذكاء', 'مواقع', 'أدوات', 'ai', 'saas', 'laravel', 'api', 'software'],
                'preferred_formats_json' => ['long', 'short', 'reel'],
                'min_p25_views'          => 1500,
            ],
            [
                'slug'                   => 'fintech_business',
                'name_ar'                => 'المال والأعمال والتجارة الإلكترونية',
                'name_en'                => 'Fintech & Business',
                'keywords_json'          => ['ميزانية', 'مصاريف', 'استثمار', 'ادخار', 'تسويق', 'بيزنس', 'متجر', 'أرباح', 'مبيعات'],
                'preferred_formats_json' => ['long', 'carousel', 'reel'],
                'min_p25_views'          => 2000,
            ],
            [
                'slug'                   => 'education_career',
                'name_ar'                => 'التعليم والمهارات والعمل الحر',
                'name_en'                => 'Education & Career',
                'keywords_json'          => ['كورس', 'تعلم', 'مذاكرة', 'شغل', 'انترفيو', 'فريلانس', 'مهارات', 'إنجليزي', 'دليل'],
                'preferred_formats_json' => ['long', 'short'],
                'min_p25_views'          => 1000,
            ],
            [
                'slug'                   => 'lifestyle_productivity',
                'name_ar'                => 'الإنتاجية وتنظيم الوقت وأسلوب الحياة',
                'name_en'                => 'Productivity & Lifestyle',
                'keywords_json'          => ['تنظيم', 'وقت', 'إنتاجية', 'عادات', 'روتين', 'مكتب', 'notion', 'تركيز'],
                'preferred_formats_json' => ['short', 'reel', 'long'],
                'min_p25_views'          => 1500,
            ],
        ];

        foreach ($defaults as $row) {
            BrandVerticalTaxonomy::updateOrCreate(['slug' => $row['slug']], $row);
        }
    }

    /**
     * Evaluate and persist creator's Brand Fit compatibility across active verticals.
     *
     * @return array<string, mixed>
     */
    public function evaluateForUser(int $userId): array
    {
        $this->ensureDefaultTaxonomies();

        $items = ContentItem::where('user_id', $userId)
            ->where('ownership_scope', 'owned')
            ->whereNotNull('latest_views')
            ->orderBy('published_at', 'desc')
            ->limit(100)
            ->get();

        $viewsList = $items->pluck('latest_views')->map(fn ($v) => (float) $v)->all();
        $p25Views = (int) round($this->percentile($viewsList, 0.25));
        $tier = $this->resolveCommercialTier($p25Views);

        $hasOAuthDemographics = ContentMetricSnapshot::query()
            ->join('content_items', 'content_items.id', '=', 'content_metric_snapshots.content_item_id')
            ->where('content_items.user_id', $userId)
            ->whereIn('content_metric_snapshots.source_mode', ['youtube_analytics_v2', 'instagram_graph', 'facebook_graph'])
            ->exists();

        $n = $items->count();
        $baseConfidence = $n >= 15 ? 85 : ($n >= 5 ? 70 : 40);
        // Without OAuth demographics/retention data, cap confidence at 55%
        $confidence = $hasOAuthDemographics ? $baseConfidence : min(55, $baseConfidence);

        $creatorText = $items->pluck('title_or_caption')->implode(' ');
        $creatorFormats = $items->pluck('format')->filter(fn ($f) => $f !== 'unknown')->unique()->values()->all();
        $verticals = BrandVerticalTaxonomy::where('is_active', true)->get();
        $corpusStats = $this->nlp->buildCorpusIdf(
            array_merge([$creatorText], $verticals->map(fn ($v) => implode(' ', $v->keywords_json ?? []))->all())
        );

        $results = [];
        foreach ($verticals as $vertical) {
            $verticalDoc = implode(' ', $vertical->keywords_json ?? []);
            $topicSim = $creatorText !== '' ? $this->nlp->cosineSimilarity($creatorText, $verticalDoc, $corpusStats) : 0.0;

            $prefFormats = $vertical->preferred_formats_json ?? [];
            $formatMatch = !empty(array_intersect($creatorFormats, $prefFormats)) ? 1.0 : 0.4;
            $reachRatio = min(1.0, $p25Views / max(1, (int) $vertical->min_p25_views));

            $fitScore = round(min(99.0, ($topicSim * 55.0) + ($reachRatio * 30.0) + ($formatMatch * 15.0)), 2);

            $reasons = [
                sprintf('الوصول المستقر (P25): %s مشاهدة/منشور (الفئة: %s).', number_format($p25Views), $tier),
                $topicSim >= 0.15
                    ? "تطابق موضوعي قوي مع قطاع «{$vertical->name_ar}»."
                    : "تغطية موضوعية محدودة حالياً لقطاع «{$vertical->name_ar}».",
            ];
            if (!$hasOAuthDemographics) {
                $reasons[] = 'الثقة محددة بسقف 55% لعدم ربط تحليلات الجمهور الرسمية (OAuth) بعد.';
            }

            $report = CreatorBrandFitReport::updateOrCreate(
                [
                    'user_id'       => $userId,
                    'vertical_slug' => $vertical->slug,
                    'platform'      => 'all',
                ],
                [
                    'fit_score'              => $fitScore,
                    'p25_stable_views'       => $p25Views,
                    'commercial_tier'        => $tier,
                    'confidence_score'       => $confidence,
                    'has_oauth_demographics' => $hasOAuthDemographics,
                    'is_active_paid_offer'   => false,
                    'reasons_json'           => $reasons,
                ]
            );

            $results[] = [
                'vertical_slug'          => $vertical->slug,
                'name_ar'                => $vertical->name_ar,
                'name_en'                => $vertical->name_en,
                'fit_score'              => $report->fit_score,
                'p25_stable_views'       => $report->p25_stable_views,
                'commercial_tier'        => $report->commercial_tier,
                'confidence_score'       => $report->confidence_score,
                'has_oauth_demographics' => $report->has_oauth_demographics,
                'is_active_paid_offer'   => false,
                'reasons'                => $reasons,
            ];
        }

        usort($results, fn ($a, $b) => $b['fit_score'] <=> $a['fit_score']);

        return [
            'p25_stable_views'       => $p25Views,
            'commercial_tier'        => $tier,
            'confidence_score'       => $confidence,
            'has_oauth_demographics' => $hasOAuthDemographics,
            'is_active_paid_offer'   => false,
            'disclaimer'             => self::NON_OFFER_DISCLAIMER,
            'verticals'              => $results,
        ];
    }

    /**
     * Lower-bound quantile (P25): resists single viral outliers inflating commercial readiness.
     *
     * @param  float[]  $values
     */
    public function percentile(array $values, float $q): float
    {
        $n = count($values);
        if ($n === 0) {
            return 0.0;
        }
        sort($values, SORT_NUMERIC);
        $pos = ($n - 1) * max(0.0, min(1.0, $q));
        $lo = (int) floor($pos);
        $hi = (int) ceil($pos);
        $frac = $pos - $lo;

        return $values[$lo] + $frac * ($values[$hi] - $values[$lo]);
    }

    private function resolveCommercialTier(int $p25Views): string
    {
        if ($p25Views >= 75000) {
            return 'macro';
        }
        if ($p25Views >= 15000) {
            return 'mid';
        }
        if ($p25Views >= 2000) {
            return 'micro';
        }

        return 'nano';
    }
}
