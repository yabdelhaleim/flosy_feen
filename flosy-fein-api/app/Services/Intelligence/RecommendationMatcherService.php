<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentRecommendation;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Assisted Recommendation-to-Content Matcher (Phase 5).
 * Suggests likely matches (Sim >= theta) into candidate_match_ids_json without ever
 * silently auto-linking; requires explicit user confirmation.
 */
class RecommendationMatcherService
{
    public function __construct(
        protected ArabicTopicNlpService $nlp,
        protected ContentSnapshotRecorder $recorder
    ) {
    }

    /**
     * Scan user-owned recommendations (saved/goal_created without linked_content_item_id)
     * against user's published owned ContentItems and queue top candidate suggestions.
     *
     * @return array{scanned: int, recommendations_with_candidates: int}
     */
    public function findCandidatesForUser(int $userId): array
    {
        $minSim = (float) config('intelligence.feedback.candidate_match_min_sim', 0.20);
        $maxCandidates = max(1, (int) config('intelligence.feedback.max_candidates', 3));
        $lookbackDays = max(7, (int) config('intelligence.feedback.lookback_days', 45));
        $cutoff = Carbon::now('UTC')->subDays($lookbackDays);

        $recs = ContentRecommendation::where('user_id', $userId)
            ->whereIn('status', ['saved', 'goal_created'])
            ->whereNull('linked_content_item_id')
            ->where('created_at', '>=', $cutoff)
            ->orderBy('id', 'desc')
            ->limit(50)
            ->get();

        if ($recs->isEmpty()) {
            return ['scanned' => 0, 'recommendations_with_candidates' => 0];
        }

        $items = ContentItem::where('user_id', $userId)
            ->where('ownership_scope', 'owned')
            ->whereNotNull('published_at')
            ->where('published_at', '>=', $cutoff->copy()->subDays(1))
            ->orderBy('published_at', 'desc')
            ->limit(100)
            ->get();

        if ($items->isEmpty()) {
            return ['scanned' => $recs->count(), 'recommendations_with_candidates' => 0];
        }

        $corpusTitles = [];
        foreach ($recs as $r) {
            $corpusTitles[] = $this->recommendationReferenceTitle($r);
        }
        foreach ($items as $it) {
            $corpusTitles[] = (string) $it->title_or_caption;
        }
        $corpusStats = $this->nlp->buildCorpusIdf($corpusTitles);

        $withCandidates = 0;

        foreach ($recs as $rec) {
            $recTitle = $this->recommendationReferenceTitle($rec);
            $recCreated = $rec->created_at ? $rec->created_at->copy()->subHours(24) : $cutoff;

            $matches = [];
            foreach ($items as $item) {
                if ($item->platform !== $rec->platform) {
                    continue;
                }
                if ($item->published_at !== null && $item->published_at->lt($recCreated)) {
                    continue;
                }

                $sim = $this->nlp->cosineSimilarity($recTitle, (string) $item->title_or_caption, $corpusStats);
                if ($sim >= $minSim) {
                    $matches[] = [
                        'content_item_id' => $item->id,
                        'external_id'     => $item->external_id,
                        'title'           => $item->title_or_caption,
                        'similarity'      => round($sim, 3),
                        'published_at'    => $item->published_at?->toIso8601String(),
                    ];
                }
            }

            if (!empty($matches)) {
                usort($matches, fn ($a, $b) => $b['similarity'] <=> $a['similarity']);
                $topMatches = array_slice($matches, 0, $maxCandidates);

                $rec->candidate_match_ids_json = $topMatches;
                $rec->match_confidence = $topMatches[0]['similarity'];
                $rec->save();
                $withCandidates++;
            }
        }

        return [
            'scanned'                         => $recs->count(),
            'recommendations_with_candidates' => $withCandidates,
        ];
    }

    /**
     * Confirm user's explicit selection linking a recommendation to a published ContentItem.
     */
    public function confirmMatch(int $userId, int $recommendationId, int $contentItemId): ContentRecommendation
    {
        return DB::transaction(function () use ($userId, $recommendationId, $contentItemId) {
            $rec = ContentRecommendation::where('user_id', $userId)
                ->where('id', $recommendationId)
                ->lockForUpdate()
                ->firstOrFail();

            $item = ContentItem::where('user_id', $userId)
                ->where('id', $contentItemId)
                ->lockForUpdate()
                ->firstOrFail();

            $candidates = is_array($rec->candidate_match_ids_json) ? $rec->candidate_match_ids_json : [];
            $matchedCandidate = null;
            foreach ($candidates as $cand) {
                if ((int) ($cand['content_item_id'] ?? 0) === (int) $item->id) {
                    $matchedCandidate = $cand;
                    break;
                }
            }

            $method = $matchedCandidate ? 'assisted_confirmed' : 'manual_confirmed';
            $confidence = $matchedCandidate
                ? (float) $matchedCandidate['similarity']
                : round($this->nlp->cosineSimilarity($this->recommendationReferenceTitle($rec), (string) $item->title_or_caption), 3);

            $linked = $this->recorder->linkRecommendation($rec, null, $item, null, $method);

            $linked->status = 'published';
            $linked->match_confidence = $confidence;
            $linked->candidate_match_ids_json = null;
            $linked->feedback_action_at = $linked->feedback_action_at ?? Carbon::now('UTC');
            if ($linked->predicted_z_log === null && $linked->opportunity_score !== null) {
                // Map 0..100 opportunity score linearly into conservative expected Z_log [-0.5 .. +1.5] baseline
                $linked->predicted_z_log = round((($linked->opportunity_score / 100.0) * 2.0) - 0.5, 3);
            }
            $linked->save();

            return $linked->fresh('linkedContentItem');
        });
    }

    public function dismissCandidates(int $userId, int $recommendationId): ContentRecommendation
    {
        $rec = ContentRecommendation::where('user_id', $userId)->findOrFail($recommendationId);
        $rec->candidate_match_ids_json = null;
        $rec->match_confidence = null;
        $rec->save();

        return $rec;
    }

    private function recommendationReferenceTitle(ContentRecommendation $rec): string
    {
        return (string) ($rec->edited_title
            ?: ($rec->title_candidates_json[0]['title'] ?? $rec->topic_label));
    }
}
