<?php

namespace App\Services\Intelligence;

use App\Models\ContentRecommendation;

/**
 * Separated Feedback Loop (Phase 5).
 * Strictly isolates Creator Preference Signals (save/reject/goal_created/edit) from
 * Measured Audience Outcomes (actual_z_log_7d on confirmed published videos).
 * Rejections NEVER contaminate audience performance statistics.
 */
class PreferenceWeightService
{
    /**
     * Compute creator-only preference weights per angle_tag and format.
     * Uses ONLY explicit user decisions (accepted vs rejected), zero view/outcome metrics.
     *
     * @return array{
     *     total_decisions: int,
     *     accepted_count: int,
     *     rejected_count: int,
     *     acceptance_rate: ?float,
     *     angle_weights: array<string, float>,
     *     format_weights: array<string, float>,
     *     rejection_reasons: array<string, int>
     * }
     */
    public function computeUserPreferenceProfile(int $userId): array
    {
        $recs = ContentRecommendation::where('user_id', $userId)
            ->whereIn('status', ['saved', 'goal_created', 'published', 'rejected'])
            ->get(['status', 'angle_tag', 'target_format', 'rejection_reason']);

        $accepted = 0;
        $rejected = 0;
        $angleStats = [];
        $formatStats = [];
        $rejectionReasons = [];

        foreach ($recs as $r) {
            $isRejected = $r->status === 'rejected';
            $isAccepted = !$isRejected;

            if ($isRejected) {
                $rejected++;
                $reason = $r->rejection_reason ?: 'other';
                $rejectionReasons[$reason] = ($rejectionReasons[$reason] ?? 0) + 1;
            } else {
                $accepted++;
            }

            $angle = $r->angle_tag ?: 'general';
            $angleStats[$angle]['acc'] = ($angleStats[$angle]['acc'] ?? 0) + ($isAccepted ? 1 : 0);
            $angleStats[$angle]['rej'] = ($angleStats[$angle]['rej'] ?? 0) + ($isRejected ? 1 : 0);

            $fmt = $r->target_format ?: 'long';
            $formatStats[$fmt]['acc'] = ($formatStats[$fmt]['acc'] ?? 0) + ($isAccepted ? 1 : 0);
            $formatStats[$fmt]['rej'] = ($formatStats[$fmt]['rej'] ?? 0) + ($isRejected ? 1 : 0);
        }

        $total = $accepted + $rejected;

        // Smoothed preference multiplier centered at 1.0, bounded [0.5 .. 1.5]
        $angleWeights = [];
        foreach ($angleStats as $angle => $counts) {
            $rate = ($counts['acc'] + 1.0) / ($counts['acc'] + $counts['rej'] + 2.0);
            $angleWeights[$angle] = round(0.5 + $rate, 3);
        }

        $formatWeights = [];
        foreach ($formatStats as $fmt => $counts) {
            $rate = ($counts['acc'] + 1.0) / ($counts['acc'] + $counts['rej'] + 2.0);
            $formatWeights[$fmt] = round(0.5 + $rate, 3);
        }

        arsort($angleWeights);
        arsort($formatWeights);

        return [
            'total_decisions'   => $total,
            'accepted_count'    => $accepted,
            'rejected_count'    => $rejected,
            'acceptance_rate'   => $total > 0 ? round($accepted / $total, 3) : null,
            'angle_weights'     => $angleWeights,
            'format_weights'    => $formatWeights,
            'rejection_reasons' => $rejectionReasons,
        ];
    }

    /**
     * Compute measured audience performance outcomes ONLY from confirmed published content
     * with evaluated 7d Z_log metrics. Rejected recommendations are strictly excluded.
     *
     * @return array{
     *     evaluated_count: int,
     *     avg_actual_z_log_7d: ?float,
     *     avg_predicted_z_log: ?float,
     *     win_rate: ?float,
     *     mae_prediction_error: ?float,
     *     recent_outcomes: array<int, array<string, mixed>>
     * }
     */
    public function computeAudienceOutcomeProfile(int $userId): array
    {
        $evaluated = ContentRecommendation::where('user_id', $userId)
            ->where('status', 'published')
            ->whereNotNull('linked_content_item_id')
            ->whereNotNull('actual_z_log_7d')
            ->orderBy('outcome_evaluated_at', 'desc')
            ->get();

        $n = $evaluated->count();
        if ($n === 0) {
            return [
                'evaluated_count'      => 0,
                'avg_actual_z_log_7d'  => null,
                'avg_predicted_z_log'  => null,
                'win_rate'             => null,
                'mae_prediction_error' => null,
                'recent_outcomes'      => [],
            ];
        }

        $actualSum = 0.0;
        $predSum = 0.0;
        $predCount = 0;
        $absErrSum = 0.0;
        $wins = 0;

        $recent = [];
        foreach ($evaluated as $rec) {
            $actual = (float) $rec->actual_z_log_7d;
            $actualSum += $actual;
            if ($actual > 0.0) {
                $wins++;
            }
            if ($rec->predicted_z_log !== null) {
                $pred = (float) $rec->predicted_z_log;
                $predSum += $pred;
                $absErrSum += abs($actual - $pred);
                $predCount++;
            }

            if (count($recent) < 10) {
                $recent[] = [
                    'id'              => $rec->id,
                    'title'           => $rec->edited_title ?: ($rec->title_candidates_json[0]['title'] ?? $rec->topic_label),
                    'angle_tag'       => $rec->angle_tag,
                    'target_format'   => $rec->target_format,
                    'predicted_z_log' => $rec->predicted_z_log,
                    'actual_z_log_7d' => $rec->actual_z_log_7d,
                    'evaluated_at'    => $rec->outcome_evaluated_at?->toIso8601String(),
                ];
            }
        }

        return [
            'evaluated_count'      => $n,
            'avg_actual_z_log_7d'  => round($actualSum / $n, 3),
            'avg_predicted_z_log'  => $predCount > 0 ? round($predSum / $predCount, 3) : null,
            'win_rate'             => round($wins / $n, 3),
            'mae_prediction_error' => $predCount > 0 ? round($absErrSum / $predCount, 3) : null,
            'recent_outcomes'      => $recent,
        ];
    }
}
