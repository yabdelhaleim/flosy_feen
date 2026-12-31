<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ContentMetricSnapshotArchive extends Model
{
    use HasFactory;

    protected $table = 'content_metric_snapshots_archive';

    protected $fillable = [
        'original_snapshot_id',
        'content_item_id',
        'snapshot_type',
        'source_mode',
        'metric_schema_version',
        'idempotency_key',
        'seconds_since_publish',
        'captured_at',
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
        'archived_at',
    ];

    protected $casts = [
        'captured_at'          => 'datetime',
        'archived_at'          => 'datetime',
        'platform_extras_json' => 'array',
    ];
}
