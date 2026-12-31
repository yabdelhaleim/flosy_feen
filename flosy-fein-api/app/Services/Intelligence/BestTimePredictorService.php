<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentRecommendation;
use App\Models\PredictionAuditLog;

/**
 * Evidence-Gated Best-Time (28-Window Empirical Bayes) & Outcome Interval Predictor (Phase 9).
 * Refuses to recommend a best publishing window or outcome band when evidence gates fail
 * or when out-of-sample MAE fails to outperform the global median baseline.
 */
class BestTimePredictorService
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
        0 => 'فجراً (00:00–06:00 UTC)',
        1 => 'صباحاً (06:00–12:00 UTC)',
        2 => 'ظهراً/عصراً (12:00–18:00 UTC)',
        3 => 'مساءً (18:00–24:00 UTC)',
    ];

    public function __construct(
        protected MetricNormalizationService $normalizer,
        protected PredictionGateService $gates,
        protected FunnelCalibrationService $funnel,
        protected BrandFitScoringService $brandFit,
        protected ArabicTopicNlpService $nlp
    ) {
    }

    /**
     * Generate complete gated predictive bundle for a creator.
     *
     * @return array<string, mixed>
     */
    public function predictForUser(int $userId, string $platform = 'youtube'): array
    {
        $gates = $this->gates->evaluateAllGates($userId, $platform);
        $funnel = $this->funnel->calibrateForUser($userId, $platform);

        $bestTime = $this->evaluateBestTime($userId, $platform, $gates['best_time']);
        $topicPred = $this->evaluateTopicPredictor($userId, $platform, $gates['topic']);
        $formatPred = $this->evaluateFormatPredictor($userId, $platform, $gates['format']);
        $outcomeBand = $this->evaluateOutcomeInterval($userId, $gates['outcome']);

        return [
            'predictors_enabled' => (bool) config('intelligence.predictors_enabled'),
            'gates'              => $gates,
            'funnel_attribution' => $funnel,
            'best_time'          => $bestTime,
            'topic_prediction'   => $topicPred,
            'format_prediction'  => $formatPred,
            'outcome_interval'   => $outcomeBand,
        ];
    }

    private function evaluateBestTime(int $userId, string $platform, array $gate): array
    {
        if ($gate['status'] !== 'eligible') {
            $this->logAudit($userId, 'best_time', 'insufficient_evidence', $gate['current'], $gate['required'], null, null, [
                'reason' => $gate['progress_label'],
            ]);

            return [
                'status'         => 'insufficient_evidence',
                'progress_label' => $gate['progress_label'],
                'best_window'    => null,
                'mae_score'      => null,
                'baseline_mae'   => null,
            ];
        }

        $rows = ContentMetricSnapshot::query()
            ->join('content_items', 'content_items.id', '=', 'content_metric_snapshots.content_item_id')
            ->where('content_items.user_id', $userId)
            ->where('content_items.platform', $platform)
            ->where('content_items.ownership_scope', 'owned')
            ->where('content_metric_snapshots.snapshot_type', 'milestone')
            ->where('content_metric_snapshots.milestone_label', '24h')
            ->whereNotNull('content_items.published_at')
            ->whereNotNull('content_metric_snapshots.views')
            ->orderBy('content_items.published_at', 'asc')
            ->get([
                'content_items.published_at',
                'content_metric_snapshots.views',
            ]);

        $priorStrength = max(1.0, (float) config('intelligence.predictors.bayes_prior_strength', 5.0));
        $observations = [];
        foreach ($rows as $r) {
            $pub = \Carbon\Carbon::parse((string) $r->published_at)->utc();
            $day = (int) $pub->dayOfWeek; // 0..6
            $block = intdiv((int) $pub->hour, 6); // 0..3
            $observations[] = [
                'window' => "{$day}:{$block}",
                'day'    => $day,
                'block'  => $block,
                'log_v'  => log(1.0 + max(0.0, (float) $r->views)),
            ];
        }

        // Chronological 70/30 out-of-sample split to verify Empirical Bayes beats global median baseline
        $splitIdx = (int) floor(count($observations) * 0.70);
        $train = array_slice($observations, 0, $splitIdx);
        $test = array_slice($observations, $splitIdx);

        $trainMedian = $this->normalizer->median(array_column($train, 'log_v'));
        $windowResiduals = [];
        foreach ($train as $obs) {
            $windowResiduals[$obs['window']][] = $obs['log_v'] - $trainMedian;
        }

        $shrunkOffsets = [];
        foreach ($windowResiduals as $wKey => $resids) {
            $k = count($resids);
            $meanRes = array_sum($resids) / $k;
            $shrunkOffsets[$wKey] = ($k / ($k + $priorStrength)) * $meanRes;
        }

        $modelAbsErr = 0.0;
        $baseAbsErr = 0.0;
        foreach ($test as $t) {
            $pred = $trainMedian + ($shrunkOffsets[$t['window']] ?? 0.0);
            $modelAbsErr += abs($t['log_v'] - $pred);
            $baseAbsErr += abs($t['log_v'] - $trainMedian);
        }

        $nTest = max(1, count($test));
        $maeModel = round($modelAbsErr / $nTest, 4);
        $maeBase = round($baseAbsErr / $nTest, 4);

        if ($maeModel >= $maeBase) {
            $this->logAudit($userId, 'best_time', 'insufficient_evidence', count($observations), $gate['required'], $maeModel, $maeBase, [
                'reason' => 'no_out_of_sample_improvement',
            ]);

            return [
                'status'         => 'insufficient_evidence',
                'progress_label' => 'البيانات الحالية لا تُظهر فارقاً إحصائياً موثوقاً بين أوقات النشر بعد.',
                'best_window'    => null,
                'mae_score'      => $maeModel,
                'baseline_mae'   => $maeBase,
            ];
        }

        // Refit on full sample to pick strongest shrunk window
        $fullMedian = $this->normalizer->median(array_column($observations, 'log_v'));
        $fullRes = [];
        foreach ($observations as $obs) {
            $fullRes[$obs['window']][] = $obs['log_v'] - $fullMedian;
        }

        $bestKey = null;
        $bestScore = -INF;
        foreach ($fullRes as $wKey => $resids) {
            $k = count($resids);
            if ($k < 2) {
                continue;
            }
            $shrunk = ($k / ($k + $priorStrength)) * (array_sum($resids) / $k);
            if ($shrunk > $bestScore) {
                $bestScore = $shrunk;
                $bestKey = $wKey;
            }
        }

        $bestWindow = null;
        if ($bestKey !== null) {
            [$d, $b] = array_map('intval', explode(':', $bestKey));
            $bestWindow = [
                'window_key' => $bestKey,
                'day_ar'     => self::DAY_NAMES_AR[$d] ?? '',
                'block_ar'   => self::HOUR_WINDOWS_AR[$b] ?? '',
                'lift_log'   => round($bestScore, 3),
            ];
        }

        $status = $bestWindow ? 'active' : 'insufficient_evidence';
        $this->logAudit($userId, 'best_time', $status, count($observations), $gate['required'], $maeModel, $maeBase, [
            'best_window' => $bestWindow,
        ]);

        return [
            'status'         => $status,
            'progress_label' => $gate['progress_label'],
            'best_window'    => $bestWindow,
            'mae_score'      => $maeModel,
            'baseline_mae'   => $maeBase,
        ];
    }

    private function evaluateOutcomeInterval(int $userId, array $gate): array
    {
        if ($gate['status'] !== 'eligible') {
            return [
                'status'         => 'insufficient_evidence',
                'progress_label' => $gate['progress_label'],
                'p25_z_log'      => null,
                'p75_z_log'      => null,
            ];
        }

        $zVals = ContentRecommendation::where('user_id', $userId)
            ->where('status', 'published')
            ->whereNotNull('actual_z_log_7d')
            ->pluck('actual_z_log_7d')
            ->map(fn ($v) => (float) $v)
            ->all();

        $p25 = round($this->brandFit->percentile($zVals, 0.25), 3);
        $p75 = round($this->brandFit->percentile($zVals, 0.75), 3);

        $this->logAudit($userId, 'outcome', 'active', count($zVals), $gate['required'], null, null, [
            'p25_z_log' => $p25,
            'p75_z_log' => $p75,
        ]);

        return [
            'status'         => 'active',
            'progress_label' => $gate['progress_label'],
            'p25_z_log'      => $p25,
            'p75_z_log'      => $p75,
        ];
    }

    /**
     * Evidence-gated Empirical Bayes Topic Predictor (chronological 70/30 out-of-sample MAE verified).
     */
    private function evaluateTopicPredictor(int $userId, string $platform, array $gate): array
    {
        if ($gate['status'] !== 'eligible') {
            return [
                'status'         => 'insufficient_evidence',
                'progress_label' => $gate['progress_label'],
                'top_topics'     => [],
                'mae_score'      => null,
                'baseline_mae'   => null,
            ];
        }

        $items = ContentItem::where('user_id', $userId)
            ->where('platform', $platform)
            ->where('ownership_scope', 'owned')
            ->whereNotNull('latest_views')
            ->orderBy('published_at', 'asc')
            ->limit(150)
            ->get(['title_or_caption', 'latest_views']);

        $priorStrength = max(1.0, (float) config('intelligence.predictors.bayes_prior_strength', 5.0));
        $observations = [];
        foreach ($items as $it) {
            $toks = $this->nlp->extractContentTokens((string) $it->title_or_caption)['unigrams'];
            $observations[] = [
                'keys'  => $toks,
                'log_v' => log(1.0 + max(0.0, (float) $it->latest_views)),
            ];
        }

        $eval = $this->runEmpiricalBayesOutOfSample($observations, $priorStrength);
        if (!$eval['beats_baseline'] || empty($eval['active_lifts'])) {
            $this->logAudit($userId, 'topic', 'insufficient_evidence', count($observations), $gate['required'], $eval['mae_model'], $eval['mae_base'], [
                'reason' => 'no_out_of_sample_improvement',
            ]);

            return [
                'status'         => 'insufficient_evidence',
                'progress_label' => 'تنوع المواضيع الحالي لا يحقق تحسناً إحصائياً مؤكداً عن خط الأساس بعد.',
                'top_topics'     => [],
                'mae_score'      => $eval['mae_model'],
                'baseline_mae'   => $eval['mae_base'],
            ];
        }

        $topTopics = [];
        foreach (array_slice($eval['active_lifts'], 0, 5, true) as $tok => $lift) {
            $topTopics[] = ['topic' => $tok, 'lift_log' => round($lift, 3)];
        }

        $this->logAudit($userId, 'topic', 'active', count($observations), $gate['required'], $eval['mae_model'], $eval['mae_base'], [
            'top_topics' => $topTopics,
        ]);

        return [
            'status'         => 'active',
            'progress_label' => $gate['progress_label'],
            'top_topics'     => $topTopics,
            'mae_score'      => $eval['mae_model'],
            'baseline_mae'   => $eval['mae_base'],
        ];
    }

    /**
     * Evidence-gated Empirical Bayes Format Predictor ('short' vs 'long', strictly excluding 'unknown').
     */
    private function evaluateFormatPredictor(int $userId, string $platform, array $gate): array
    {
        if ($gate['status'] !== 'eligible') {
            return [
                'status'         => 'insufficient_evidence',
                'progress_label' => $gate['progress_label'],
                'best_format'    => null,
                'format_lifts'   => [],
                'mae_score'      => null,
                'baseline_mae'   => null,
            ];
        }

        $items = ContentItem::where('user_id', $userId)
            ->where('platform', $platform)
            ->where('ownership_scope', 'owned')
            ->whereIn('format', ['short', 'long', 'reel', 'carousel', 'video', 'static'])
            ->whereNotNull('latest_views')
            ->orderBy('published_at', 'asc')
            ->limit(150)
            ->get(['format', 'latest_views']);

        $priorStrength = max(1.0, (float) config('intelligence.predictors.bayes_prior_strength', 5.0));
        $observations = [];
        foreach ($items as $it) {
            $observations[] = [
                'keys'  => [$it->format],
                'log_v' => log(1.0 + max(0.0, (float) $it->latest_views)),
            ];
        }

        $eval = $this->runEmpiricalBayesOutOfSample($observations, $priorStrength);
        if (!$eval['beats_baseline'] || empty($eval['active_lifts'])) {
            $this->logAudit($userId, 'format', 'insufficient_evidence', count($observations), $gate['required'], $eval['mae_model'], $eval['mae_base'], [
                'reason' => 'no_out_of_sample_improvement',
            ]);

            return [
                'status'         => 'insufficient_evidence',
                'progress_label' => 'الأداء بين الصيغ متقارب إحصائياً ولا يرجح صيغة محددة بعد.',
                'best_format'    => null,
                'format_lifts'   => [],
                'mae_score'      => $eval['mae_model'],
                'baseline_mae'   => $eval['mae_base'],
            ];
        }

        $lifts = array_map(fn ($v) => round($v, 3), $eval['active_lifts']);
        $bestFormat = array_key_first($lifts);

        $this->logAudit($userId, 'format', 'active', count($observations), $gate['required'], $eval['mae_model'], $eval['mae_base'], [
            'best_format' => $bestFormat,
            'lifts'       => $lifts,
        ]);

        return [
            'status'         => 'active',
            'progress_label' => $gate['progress_label'],
            'best_format'    => $bestFormat,
            'format_lifts'   => $lifts,
            'mae_score'      => $eval['mae_model'],
            'baseline_mae'   => $eval['mae_base'],
        ];
    }

    /**
     * Shared chronological 70/30 Empirical Bayes shrinkage evaluator for multi-key observations.
     *
     * @param  array<int, array{keys: string[], log_v: float}>  $observations
     * @return array{mae_model: float, mae_base: float, beats_baseline: bool, active_lifts: array<string, float>}
     */
    private function runEmpiricalBayesOutOfSample(array $observations, float $priorStrength): array
    {
        $n = count($observations);
        $splitIdx = max(1, (int) floor($n * 0.70));
        $train = array_slice($observations, 0, $splitIdx);
        $test = array_slice($observations, $splitIdx);

        $trainMedian = $this->normalizer->median(array_column($train, 'log_v'));
        $residualsByKey = [];
        foreach ($train as $obs) {
            foreach ($obs['keys'] as $k) {
                $residualsByKey[$k][] = $obs['log_v'] - $trainMedian;
            }
        }

        $shrunk = [];
        foreach ($residualsByKey as $k => $resids) {
            $cnt = count($resids);
            $shrunk[$k] = ($cnt / ($cnt + $priorStrength)) * (array_sum($resids) / $cnt);
        }

        $modelErr = 0.0;
        $baseErr = 0.0;
        foreach ($test as $t) {
            $offsets = array_values(array_filter(array_map(fn ($k) => $shrunk[$k] ?? null, $t['keys']), fn ($v) => $v !== null));
            $adj = !empty($offsets) ? (array_sum($offsets) / count($offsets)) : 0.0;
            $modelErr += abs($t['log_v'] - ($trainMedian + $adj));
            $baseErr += abs($t['log_v'] - $trainMedian);
        }

        $nTest = max(1, count($test));
        $maeModel = round($modelErr / $nTest, 4);
        $maeBase = round($baseErr / $nTest, 4);

        $fullMedian = $this->normalizer->median(array_column($observations, 'log_v'));
        $fullRes = [];
        foreach ($observations as $obs) {
            foreach ($obs['keys'] as $k) {
                $fullRes[$k][] = $obs['log_v'] - $fullMedian;
            }
        }

        $activeLifts = [];
        foreach ($fullRes as $k => $resids) {
            $cnt = count($resids);
            if ($cnt >= 2) {
                $activeLifts[$k] = ($cnt / ($cnt + $priorStrength)) * (array_sum($resids) / $cnt);
            }
        }
        arsort($activeLifts);

        return [
            'mae_model'      => $maeModel,
            'mae_base'       => $maeBase,
            'beats_baseline' => $maeModel < $maeBase,
            'active_lifts'   => $activeLifts,
        ];
    }

    private function logAudit(
        int $userId,
        string $type,
        string $status,
        int $sample,
        int $required,
        ?float $mae,
        ?float $baseMae,
        array $payload
    ): void {
        PredictionAuditLog::create([
            'user_id'                 => $userId,
            'predictor_type'          => $type,
            'status'                  => $status,
            'sample_size'             => $sample,
            'required_sample'         => $required,
            'mae_score'               => $mae,
            'baseline_mae'            => $baseMae,
            'prediction_payload_json' => $payload,
        ]);
    }
}
