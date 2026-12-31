<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ContentRecommendation extends Model
{
    use HasFactory;

    public const STATUSES = ['suggested', 'saved', 'rejected', 'goal_created', 'published'];

    public const REJECTION_REASONS = [
        'not_my_style',
        'already_covered',
        'wrong_audience',
        'too_difficult',
        'low_timing_fit',
        'other',
    ];

    protected $fillable = [
        'user_id',
        'platform_connection_id',
        'platform',
        'target_format',
        'duration_bucket',
        'topic_label',
        'edited_title',
        'tokens_json',
        'angle_tag',
        'hook_pattern',
        'title_candidates_json',
        'script_outline_json',
        'strategy_version',
        'opportunity_score',
        'confidence_score',
        'reasons_json',
        'status',
        'rejection_reason',
        'feedback_action_at',
        'goal_id',
        'linked_content_item_id',
        'candidate_match_ids_json',
        'match_method',
        'match_confidence',
        'predicted_z_log',
        'actual_z_log_7d',
        'outcome_evaluated_at',
    ];

    protected $casts = [
        'tokens_json'              => 'array',
        'title_candidates_json'    => 'array',
        'script_outline_json'      => 'array',
        'reasons_json'             => 'array',
        'candidate_match_ids_json' => 'array',
        'opportunity_score'        => 'float',
        'confidence_score'         => 'integer',
        'match_confidence'         => 'float',
        'predicted_z_log'          => 'float',
        'actual_z_log_7d'          => 'float',
        'feedback_action_at'       => 'datetime',
        'outcome_evaluated_at'     => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function connection()
    {
        return $this->belongsTo(PlatformConnection::class, 'platform_connection_id');
    }

    public function goal()
    {
        return $this->belongsTo(Goal::class, 'goal_id');
    }

    public function linkedContentItem()
    {
        return $this->belongsTo(ContentItem::class, 'linked_content_item_id');
    }
}
