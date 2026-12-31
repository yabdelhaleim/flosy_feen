<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Deterministic statistical normalization engine (Phase 3).
 * Computes Leave-One-Out Log-Median & MAD baselines (Z_log), age-bracketed
 * diagnostics with <24h early_monitoring guards, and format-isolated Channel DNA.
 */
class MetricNormalizationService
{
    public const MAD_CONSISTENCY_CONSTANT = 1.4826;

    /**
     * Age brackets in hours: [min_inclusive, max_exclusive].
     */
    public const AGE_BRACKETS = [
        'B0' => [0.0, 6.0],       // <6h: too early for rescue alerts
        'B1' => [6.0, 24.0],      // 6–24h: early monitoring only
        'B2' => [24.0, 72.0],     // 24–72h: early milestone window
        'B3' => [72.0, 168.0],    // 3–7d
        'B4' => [168.0, 720.0],   // 7–30d
        'B5' => [720.0, INF],     // 30d+
    ];

    public function madFloor(): float
    {
        return max(0.05, (float) config('intelligence.normalization.mad_floor', 0.25));
    }

    public function minSampleSize(): int
    {
        return max(3, (int) config('intelligence.normalization.min_sample_size', 5));
    }

    public function earlyMonitoringHours(): int
    {
        return max(6, (int) config('intelligence.normalization.early_monitoring_hours', 24));
    }

    /**
     * Classify an observation's age in hours into B0..B5.
     */
    public function resolveAgeBracket(?float $ageHours): string
    {
        if ($ageHours === null || $ageHours < 0) {
            return 'B0';
        }

        foreach (self::AGE_BRACKETS as $bracket => [$minH, $maxH]) {
            if ($ageHours >= $minH && $ageHours < $maxH) {
                return $bracket;
            }
        }

        return 'B5';
    }

    /**
     * Compute Leave-One-Out Log-Median & MAD Z_log for a target value against reference values.
     * Caller passes $referenceValues WITHOUT the target element (or uses normalizePopulation()).
     *
     * @param  array<int, int|float>  $referenceViews
     * @return array{
     *     z_log: float,
     *     log_value: float,
     *     median_log: float,
     *     mad_log: float,
     *     sigma_log: float,
     *     baseline_median_views: float,
     *     multiplier_vs_median: float,
     *     sample_size: int,
     *     confidence: 'none'|'low'|'medium'|'high'
     * }
     */
    public function scoreAgainstReference(float $targetViews, array $referenceViews): array
    {
        $cleanRefs = array_values(array_map(
            fn ($v) => log(1.0 + max(0.0, (float) $v)),
            array_filter($referenceViews, fn ($v) => $v !== null && is_numeric($v))
        ));

        $n = count($cleanRefs);
        $logTarget = log(1.0 + max(0.0, $targetViews));

        if ($n < 2) {
            return [
                'z_log'                 => 0.0,
                'log_value'             => round($logTarget, 4),
                'median_log'            => round($logTarget, 4),
                'mad_log'               => 0.0,
                'sigma_log'             => $this->madFloor(),
                'baseline_median_views' => round(max(0.0, $targetViews), 2),
                'multiplier_vs_median'  => 1.0,
                'sample_size'           => $n,
                'confidence'            => 'none',
            ];
        }

        $medianLog = $this->median($cleanRefs);
        $absDevs = array_map(fn (float $x) => abs($x - $medianLog), $cleanRefs);
        $madLog = $this->median($absDevs);
        $sigmaLog = max($this->madFloor(), self::MAD_CONSISTENCY_CONSTANT * $madLog);
        $zLog = ($logTarget - $medianLog) / $sigmaLog;

        $baselineViews = max(0.0, exp($medianLog) - 1.0);
        $multiplier = $baselineViews > 0.0
            ? max(0.0, $targetViews) / $baselineViews
            : ($targetViews > 0 ? round($targetViews, 2) : 1.0);

        $confidence = $this->resolveConfidence($n, $madLog);

        return [
            'z_log'                 => round($zLog, 3),
            'log_value'             => round($logTarget, 4),
            'median_log'            => round($medianLog, 4),
            'mad_log'               => round($madLog, 4),
            'sigma_log'             => round($sigmaLog, 4),
            'baseline_median_views' => round($baselineViews, 2),
            'multiplier_vs_median'  => round($multiplier, 2),
            'sample_size'           => $n,
            'confidence'            => $confidence,
        ];
    }

    /**
     * Normalize every element in an indexed video list using strict Leave-One-Out baselines
     * within the same (format) bucket while excluding 'unknown' format contamination when requested.
     *
     * @param  array<int, array<string, mixed>>  $videos
     * @return array<int, array<string, mixed>>
     */
    public function normalizeCatalog(array $videos, bool $isolateByFormat = true, ?CarbonInterface $nowUtc = null): array
    {
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');
        $enriched = [];

        foreach ($videos as $idx => $v) {
            $format = $this->resolveVideoFormat($v);
            $views = isset($v['views']) && is_numeric($v['views']) ? max(0.0, (float) $v['views']) : null;
            $ageHours = $this->resolveAgeHours($v, $now);

            $refs = [];
            if ($views !== null && (!$isolateByFormat || $format !== 'unknown')) {
                foreach ($videos as $j => $peer) {
                    if ($j === $idx) {
                        continue; // Strict Leave-One-Out exclusion
                    }
                    if (!isset($peer['views']) || !is_numeric($peer['views'])) {
                        continue;
                    }
                    if ($isolateByFormat && $this->resolveVideoFormat($peer) !== $format) {
                        continue;
                    }
                    $refs[] = (float) $peer['views'];
                }
            }

            $stats = $views !== null
                ? $this->scoreAgainstReference($views, $refs)
                : $this->scoreAgainstReference(0.0, []);

            $v['v2_format'] = $format;
            $v['v2_age_hours'] = $ageHours !== null ? round($ageHours, 2) : null;
            $v['v2_age_bracket'] = $this->resolveAgeBracket($ageHours);
            $v['v2_z_log'] = $stats['z_log'];
            $v['v2_multiplier'] = $stats['multiplier_vs_median'];
            $v['v2_confidence'] = $stats['confidence'];
            $v['v2_baseline_median'] = $stats['baseline_median_views'];
            $v['v2_sample_size'] = $stats['sample_size'];

            $enriched[] = $v;
        }

        return $enriched;
    }

    /**
     * Age-aware diagnostic check replacing naive raw-mean <0.6x rescue rules.
     * Guarantees 0 false rescue alerts for videos <24h or insufficient/zero-variance samples.
     *
     * @param  array<int, array<string, mixed>>  $videos
     * @return array<string, mixed>|null
     */
    public function diagnoseLatestVideo(
        array $videos,
        ?int $userId = null,
        ?string $externalAccountId = null,
        ?CarbonInterface $nowUtc = null
    ): ?array {
        if (empty($videos)) {
            return null;
        }

        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');
        $latest = $videos[0];
        $views = (int) ($latest['views'] ?? 0);
        $title = (string) ($latest['title'] ?? '');
        $format = $this->resolveVideoFormat($latest);
        $ageHours = $this->resolveAgeHours($latest, $now);
        $bracket = $this->resolveAgeBracket($ageHours);

        // Hard guard: videos under early_monitoring_hours (<24h by default, brackets B0/B1) NEVER emit false 'rescue'.
        $earlyHours = $this->earlyMonitoringHours();
        if ($ageHours !== null && $ageHours < $earlyHours) {
            $roundedH = max(1, (int) round($ageHours));

            return [
                'status'                 => 'early_monitoring',
                'title'                  => $title,
                'ratio'                  => 1.0,
                'z_log'                  => null,
                'multiplier_vs_median'   => null,
                'baseline_median_views'  => null,
                'age_hours'              => round($ageHours, 1),
                'age_bracket'            => $bracket,
                'sample_size'            => 0,
                'confidence'             => 'low',
                'diagnostic_mode'        => 'early_monitoring_guard',
                'message'                => "مراقبة مبكرة ⏳: فيديو «{$title}» نُشر منذ {$roundedH} ساعة فقط (أقل من {$earlyHours} ساعة). بدري جداً الحكم على أدائه أو إطلاق إنذار إنقاذ.",
                'suggested_action'       => null,
                'alternative_titles'     => [],
            ];
        }

        // Prefer empirical 24h milestone snapshots from DB for B2 ([24h..72h)) if >= minSampleSize exist.
        $stats = null;
        $diagnosticMode = 'leave_one_out_catalog';
        $latestExternalId = trim((string) ($latest['id'] ?? $latest['external_id'] ?? ''));

        if ($userId !== null && $bracket === 'B2') {
            $snapshotRefs = $this->loadEmpirical24hSnapshotViews($userId, $externalAccountId, $format, $latestExternalId);
            if (count($snapshotRefs) >= $this->minSampleSize()) {
                $stats = $this->scoreAgainstReference((float) $views, $snapshotRefs);
                $diagnosticMode = 'empirical_24h_snapshots';
            }
        }

        // Fallback for B2..B5: compare against same-bracket peers first; then >=7d (B4/B5) peers of same known format.
        if ($stats === null) {
            $sameBracketRefs = [];
            $matureRefs = [];
            $allFormatRefs = [];

            foreach ($videos as $idx => $peer) {
                if ($idx === 0) {
                    continue;
                }
                if (!isset($peer['views']) || !is_numeric($peer['views'])) {
                    continue;
                }
                $peerFormat = $this->resolveVideoFormat($peer);
                if ($format !== 'unknown' && $peerFormat !== 'unknown' && $peerFormat !== $format) {
                    continue;
                }

                $peerViews = (float) $peer['views'];
                $peerAge = $this->resolveAgeHours($peer, $now);
                $peerBracket = $this->resolveAgeBracket($peerAge);

                $allFormatRefs[] = $peerViews;
                if ($peerBracket === $bracket) {
                    $sameBracketRefs[] = $peerViews;
                }
                if ($peerAge === null || $peerAge >= 168.0) { // B4/B5 completed peers
                    $matureRefs[] = $peerViews;
                }
            }

            if (count($sameBracketRefs) >= $this->minSampleSize()) {
                $stats = $this->scoreAgainstReference((float) $views, $sameBracketRefs);
                $diagnosticMode = "same_age_bracket_{$bracket}";
            } elseif (count($matureRefs) >= $this->minSampleSize()) {
                $stats = $this->scoreAgainstReference((float) $views, $matureRefs);
                $diagnosticMode = 'mature_catalog_baseline';
            } else {
                $stats = $this->scoreAgainstReference((float) $views, $allFormatRefs);
                $diagnosticMode = 'small_sample_catalog';
            }
        }

        $zLog = $stats['z_log'];
        $multiplier = $stats['multiplier_vs_median'];
        $confidence = $stats['confidence'];

        // During early B2 (<72h) without empirical 24h snapshots OR with insufficient sample confidence ('low'/'none'),
        // do NOT raise a panic 'rescue' alert; surface calibrated monitoring status unless outperforming strongly.
        if ($zLog >= 1.0 && $multiplier >= 1.5 && $confidence !== 'none') {
            return [
                'status'                => 'double_down',
                'title'                 => $title,
                'ratio'                 => $multiplier,
                'z_log'                 => $zLog,
                'multiplier_vs_median'  => $multiplier,
                'baseline_median_views' => $stats['baseline_median_views'],
                'age_hours'             => $ageHours !== null ? round($ageHours, 1) : null,
                'age_bracket'           => $bracket,
                'sample_size'           => $stats['sample_size'],
                'confidence'            => $confidence,
                'diagnostic_mode'       => $diagnosticMode,
                'message'               => "فيديو «{$title}» متفوق إحصائياً ({$multiplier}x من الوسيط، Z={$zLog})! اعمل منه جزء تاني أو Short خلال 48 ساعة لركوب الموجة 🔥",
                'suggested_action'      => "جزء تاني / Short من: {$title}",
                'alternative_titles'    => [],
            ];
        }

        $hasRescueEvidence = ($confidence === 'medium' || $confidence === 'high')
            && ($bracket !== 'B2' || $diagnosticMode === 'empirical_24h_snapshots');

        if (!$hasRescueEvidence && ($zLog <= -0.85 || $multiplier < 0.65)) {
            return [
                'status'                => 'early_monitoring',
                'title'                 => $title,
                'ratio'                 => $multiplier,
                'z_log'                 => $zLog,
                'multiplier_vs_median'  => $multiplier,
                'baseline_median_views' => $stats['baseline_median_views'],
                'age_hours'             => $ageHours !== null ? round($ageHours, 1) : null,
                'age_bracket'           => $bracket,
                'sample_size'           => $stats['sample_size'],
                'confidence'            => $confidence,
                'diagnostic_mode'       => $diagnosticMode,
                'message'               => "متابعة إحصائية ({$multiplier}x من الوسيط): العينة المرجعية المماثلة في العمر أو الصيغة ما زالت محدودة ({$stats['sample_size']} فيديو) — استمر في جمع البيانات قبل تعديل العنوان.",
                'suggested_action'      => null,
                'alternative_titles'    => [],
            ];
        }

        if ($hasRescueEvidence && $zLog <= -0.85 && $multiplier < 0.65) {
            return [
                'status'                => 'rescue',
                'title'                 => $title,
                'ratio'                 => $multiplier,
                'z_log'                 => $zLog,
                'multiplier_vs_median'  => $multiplier,
                'baseline_median_views' => $stats['baseline_median_views'],
                'age_hours'             => $ageHours !== null ? round($ageHours, 1) : null,
                'age_bracket'           => $bracket,
                'sample_size'           => $stats['sample_size'],
                'confidence'            => $confidence,
                'diagnostic_mode'       => $diagnosticMode,
                'message'               => "إنقاذ سريع 🚑: فيديو «{$title}» أداؤه أقل من خط الأساس ({$multiplier}x من الوسيط، Z={$zLog}) بثقة {$confidence}. غيّر العنوان أو زاوية التقديم:",
                'suggested_action'      => null,
                'alternative_titles'    => [],
            ];
        }

        return [
            'status'                => 'healthy',
            'title'                 => $title,
            'ratio'                 => $multiplier,
            'z_log'                 => $zLog,
            'multiplier_vs_median'  => $multiplier,
            'baseline_median_views' => $stats['baseline_median_views'],
            'age_hours'             => $ageHours !== null ? round($ageHours, 1) : null,
            'age_bracket'           => $bracket,
            'sample_size'           => $stats['sample_size'],
            'confidence'            => $confidence,
            'diagnostic_mode'       => $diagnosticMode,
            'message'               => "أداء آخر فيديو «{$title}» طبيعي ({$multiplier}x من الوسيط، Z={$zLog}).",
            'suggested_action'      => null,
            'alternative_titles'    => [],
        ];
    }

    /**
     * Format-isolated, Z_log-weighted Channel DNA analysis (excludes 'unknown' format items from format winners).
     *
     * @param  array<int, array<string, mixed>>  $videos
     * @return array<string, mixed>
     */
    public function analyzeUnbiasedChannelDNA(array $videos, ArabicTopicNlpService $nlp, ?CarbonInterface $nowUtc = null): array
    {
        if (empty($videos)) {
            return [
                'top_keywords'           => [],
                'best_day'               => null,
                'peak_hour'              => null,
                'best_length_label'      => null,
                'top_video'              => null,
                'confidence'             => 'none',
                'sample_size'            => 0,
                'excluded_unknown_count' => 0,
                'format_breakdown'       => [],
            ];
        }

        $normalized = $this->normalizeCatalog($videos, true, $nowUtc);
        $knownVideos = [];
        $excludedUnknownCount = 0;

        foreach ($normalized as $v) {
            if (($v['v2_format'] ?? 'unknown') === 'unknown') {
                $excludedUnknownCount++;
                continue;
            }
            $knownVideos[] = $v;
        }

        // If all items were 'unknown' (e.g. pure RSS with no duration), avoid hiding catalog completely,
        // mark format confidence 'low' and omit format winner cleanly.
        $scoringPool = !empty($knownVideos) ? $knownVideos : $normalized;

        // Topic performance via median Z_log per stemmed token (replaces raw count of top 8 videos).
        $tokenZLogs = [];
        $daysZLogs = [];
        $hoursZLogs = [];
        $lengthBuckets = [
            'shorts'     => ['label' => 'Shorts / قصير (≤60ث أو عمودي)', 'z_logs' => []],
            'medium'     => ['label' => 'قصير (1–5 دقايق)', 'z_logs' => []],
            'sweet_spot' => ['label' => 'متوسط مثالي (5–8 دقايق)', 'z_logs' => []],
            'long'       => ['label' => 'طويل (+8 دقايق)', 'z_logs' => []],
        ];
        $formatStats = [];

        foreach ($scoringPool as $v) {
            $z = (float) ($v['v2_z_log'] ?? 0.0);
            $fmt = (string) ($v['v2_format'] ?? 'unknown');

            if ($fmt !== 'unknown') {
                $formatStats[$fmt]['z_logs'][] = $z;
                $formatStats[$fmt]['views'][] = (float) ($v['views'] ?? 0);
            }

            $tokens = $nlp->extractContentTokens((string) ($v['title'] ?? ''));
            foreach ($tokens['unigrams'] as $tok) {
                $tokenZLogs[$tok][] = $z;
            }

            if (!empty($v['published_at'])) {
                $dayName = Carbon::parse($v['published_at'])->locale('ar')->dayName;
                $daysZLogs[$dayName][] = $z;
            }
            if (isset($v['published_hour'])) {
                $hoursZLogs[(int) $v['published_hour']][] = $z;
            }

            $sec = (int) ($v['duration_seconds'] ?? $v['duration_sec'] ?? 0);
            if ($sec > 0 && $fmt !== 'unknown') {
                $bKey = $sec <= 60 ? 'shorts' : ($sec < 300 ? 'medium' : ($sec <= 480 ? 'sweet_spot' : 'long'));
                $lengthBuckets[$bKey]['z_logs'][] = $z;
            }
        }

        // Rank topics by median Z_log (minimum 2 occurrences if available, else 1).
        $topicMedians = [];
        $hasRepeatedTokens = count(array_filter($tokenZLogs, fn ($arr) => count($arr) >= 2)) > 0;
        foreach ($tokenZLogs as $tok => $vals) {
            if ($hasRepeatedTokens && count($vals) < 2) {
                continue;
            }
            $topicMedians[$tok] = $this->median($vals);
        }
        arsort($topicMedians);

        $bestLengthLabel = null;
        $bestLengthScore = -INF;
        foreach ($lengthBuckets as $b) {
            if (!empty($b['z_logs'])) {
                $med = $this->median($b['z_logs']);
                if ($med > $bestLengthScore) {
                    $bestLengthScore = $med;
                    $bestLengthLabel = $b['label'];
                }
            }
        }

        $bestDay = null;
        $bestDayScore = -INF;
        foreach ($daysZLogs as $day => $vals) {
            $med = $this->median($vals);
            if ($med > $bestDayScore) {
                $bestDayScore = $med;
                $bestDay = $day;
            }
        }

        $peakHourLabel = null;
        $bestHourScore = -INF;
        foreach ($hoursZLogs as $h => $vals) {
            $med = $this->median($vals);
            if ($med > $bestHourScore) {
                $bestHourScore = $med;
                $peakHourLabel = Carbon::createFromTime((int) $h, 0)->format('g:i A');
            }
        }

        $formatSummary = [];
        foreach ($formatStats as $fmt => $data) {
            $formatSummary[$fmt] = [
                'count'        => count($data['views']),
                'median_views' => round($this->median($data['views']), 1),
                'median_z_log' => round($this->median($data['z_logs']), 3),
            ];
        }

        // Top outlier video by Z_log (age/format-fair winner instead of oldest raw-view video).
        $sortedByZ = $scoringPool;
        usort($sortedByZ, fn ($a, $b) => ($b['v2_z_log'] <=> $a['v2_z_log']) ?: ($b['views'] <=> $a['views']));

        $nKnown = count($knownVideos);
        $confidence = $nKnown >= 15 ? 'high' : ($nKnown >= 5 ? 'medium' : 'low');

        return [
            'top_keywords'           => array_slice(array_keys($topicMedians), 0, 5),
            'best_day'               => $bestDay,
            'peak_hour'              => $peakHourLabel,
            'best_length_label'      => $bestLengthLabel,
            'top_video'              => $sortedByZ[0]['title'] ?? null,
            'confidence'             => $confidence,
            'sample_size'            => $nKnown,
            'excluded_unknown_count' => $excludedUnknownCount,
            'format_breakdown'       => $formatSummary,
        ];
    }

    /**
     * Evaluate empirical mature-catalog stability for offline backtesting (`>= 30d`).
     * Compares Leave-One-Out Log-Median stability against naive arithmetic mean under outlier perturbation.
     *
     * @param  array<int, int|float>  $matureViews
     * @return array<string, mixed>
     */
    public function evaluateOutlierRobustness(array $matureViews): array
    {
        $clean = array_values(array_filter(array_map(fn ($v) => is_numeric($v) ? (float) $v : null, $matureViews), fn ($v) => $v !== null));
        if (count($clean) < 5) {
            return ['eligible' => false, 'sample_size' => count($clean)];
        }

        $baseMean = array_sum($clean) / count($clean);
        $baseMedian = $this->median($clean);
        $perturbed = array_merge($clean, [max($baseMedian, 1.0) * 100.0]);
        $perturbedMean = array_sum($perturbed) / count($perturbed);
        $perturbedMedian = $this->median($perturbed);

        return [
            'eligible'                  => true,
            'sample_size'               => count($clean),
            'mean_shift_pct_100x'       => round(abs($perturbedMean - $baseMean) / max(1.0, $baseMean) * 100, 2),
            'median_shift_pct_100x'     => round(abs($perturbedMedian - $baseMedian) / max(1.0, $baseMedian) * 100, 2),
            'base_median'               => round($baseMedian, 2),
            'perturbed_median'          => round($perturbedMedian, 2),
        ];
    }

    /**
     * @return float[]
     */
    private function loadEmpirical24hSnapshotViews(
        int $userId,
        ?string $externalAccountId,
        string $format,
        string $excludeExternalId
    ): array {
        $query = ContentMetricSnapshot::query()
            ->join('content_items', 'content_items.id', '=', 'content_metric_snapshots.content_item_id')
            ->where('content_items.user_id', $userId)
            ->where('content_metric_snapshots.snapshot_type', 'milestone')
            ->where('content_metric_snapshots.milestone_label', '24h')
            ->whereNotNull('content_metric_snapshots.views');

        if ($externalAccountId !== null && $externalAccountId !== '') {
            $query->where('content_items.external_account_id', $externalAccountId);
        }

        if ($format !== 'unknown') {
            $query->where('content_items.format', $format);
        } else {
            $query->where('content_items.format', '!=', 'unknown');
        }

        if ($excludeExternalId !== '') {
            $query->where('content_items.external_id', '!=', $excludeExternalId);
        }

        return $query->pluck('content_metric_snapshots.views')
            ->map(fn ($v) => (float) $v)
            ->all();
    }

    private function resolveConfidence(int $n, float $madLog): string
    {
        if ($n < 2) {
            return 'none';
        }
        if ($n < $this->minSampleSize() || $madLog <= 0.00001) {
            return 'low';
        }

        return $n >= 15 ? 'high' : 'medium';
    }

    private function resolveAgeHours(array $v, Carbon $now): ?float
    {
        if (isset($v['age_hours']) && is_numeric($v['age_hours'])) {
            return max(0.0, (float) $v['age_hours']);
        }

        $rawPub = $v['published_at_iso'] ?? $v['published_at'] ?? null;
        if (empty($rawPub)) {
            return null;
        }

        try {
            $pubStr = trim((string) $rawPub);
            // Date-only strings (Y-m-d) in legacy Studio responses lack exact hour unless published_hour is supplied.
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $pubStr)) {
                $hour = isset($v['published_hour']) ? (int) $v['published_hour'] : 12;
                $pub = Carbon::parse($pubStr . sprintf(' %02d:00:00', $hour), 'UTC');
            } else {
                $pub = Carbon::parse($pubStr)->utc();
            }

            return max(0.0, ($now->getTimestamp() - $pub->getTimestamp()) / 3600.0);
        } catch (\Throwable) {
            return null;
        }
    }

    private function resolveVideoFormat(array $v): string
    {
        if (!empty($v['format']) && in_array((string) $v['format'], ['long', 'short', 'reel', 'carousel', 'video', 'static', 'live', 'unknown'], true)) {
            return (string) $v['format'];
        }

        if (!empty($v['is_live_stream'])) {
            return 'live';
        }

        $sec = isset($v['duration_seconds']) && is_numeric($v['duration_seconds'])
            ? (int) $v['duration_seconds']
            : (isset($v['duration_sec']) && is_numeric($v['duration_sec']) ? (int) $v['duration_sec'] : null);

        if ($sec === null || $sec <= 0) {
            return 'unknown';
        }

        if ($sec > 180) {
            return 'long';
        }

        if (!empty($v['published_at'])) {
            try {
                if (Carbon::parse((string) $v['published_at'])->lt(Carbon::parse('2024-10-15T00:00:00Z')) && $sec > 60) {
                    return 'long';
                }
            } catch (\Throwable) {
            }
        }

        return 'unknown';
    }

    /**
     * @param  float[]  $values
     */
    public function median(array $values): float
    {
        $n = count($values);
        if ($n === 0) {
            return 0.0;
        }

        sort($values, SORT_NUMERIC);
        $mid = intdiv($n, 2);

        if ($n % 2 === 1) {
            return (float) $values[$mid];
        }

        return ((float) $values[$mid - 1] + (float) $values[$mid]) / 2.0;
    }
}
