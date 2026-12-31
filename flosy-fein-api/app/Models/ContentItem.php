<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ContentItem extends Model
{
    use HasFactory;

    public const OWNERSHIP_SCOPES = ['owned', 'competitor', 'market_sample'];

    public const DISCOVERY_SOURCES = [
        'youtube_rss',
        'youtube_data_v3',
        'youtube_oauth',
        'youtube_analytics_v2',
        'youtube_reporting_a1',
        'manual_url',
        'instagram_graph',
        'facebook_graph',
        'tiktok_display',
    ];

    public const FORMATS = ['long', 'short', 'reel', 'carousel', 'video', 'static', 'live', 'unknown'];

    protected $fillable = [
        'user_id',
        'platform_connection_id',
        'platform',
        'ownership_scope',
        'discovery_source',
        'external_account_id',
        'format',
        'is_live_stream',
        'external_id',
        'url',
        'title_or_caption',
        'duration_sec',
        'published_at',
        'tokens_json',
        'angle_tag',
        'latest_views',
        'latest_likes',
        'latest_comments',
        'latest_synced_at',
        'latest_metric_provenance_json',
        'milestone_states_json',
    ];

    protected $casts = [
        'published_at'                  => 'datetime',
        'latest_synced_at'              => 'datetime',
        'tokens_json'                   => 'array',
        'latest_metric_provenance_json' => 'array',
        'milestone_states_json'         => 'array',
        'is_live_stream'                => 'boolean',
        'duration_sec'                  => 'integer',
        'latest_views'                  => 'integer',
        'latest_likes'                  => 'integer',
        'latest_comments'               => 'integer',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function connection()
    {
        return $this->belongsTo(PlatformConnection::class, 'platform_connection_id');
    }

    public function snapshots()
    {
        return $this->hasMany(ContentMetricSnapshot::class, 'content_item_id')
            ->orderBy('captured_at', 'asc');
    }

    public function linkedRecommendations()
    {
        return $this->hasMany(ContentRecommendation::class, 'linked_content_item_id');
    }
}
