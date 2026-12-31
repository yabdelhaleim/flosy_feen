<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ContentMetricSnapshot extends Model
{
    use HasFactory;

    protected $fillable = [
        'content_item_id',
        'snapshot_type',
        'milestone_label',
        'target_offset_sec',
        'idempotency_key',
        'source_mode',
        'metric_schema_version',
        'seconds_since_publish',
        'views',
        'unique_reach',
        'impressions',
        'likes',
        'comments',
        'shares',
        'saves',
        'ctr',
        'avg_watch_sec',
        'platform_extras_json',
        'captured_at',
    ];

    protected $casts = [
        'captured_at'           => 'datetime',
        'platform_extras_json'  => 'array',
        'target_offset_sec'     => 'integer',
        'seconds_since_publish' => 'integer',
        'views'                 => 'integer',
        'unique_reach'          => 'integer',
        'impressions'           => 'integer',
        'likes'                 => 'integer',
        'comments'              => 'integer',
        'shares'                => 'integer',
        'saves'                 => 'integer',
        'ctr'                   => 'float',
        'avg_watch_sec'         => 'float',
    ];

    public function contentItem()
    {
        return $this->belongsTo(ContentItem::class, 'content_item_id');
    }
}
