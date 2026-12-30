<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GrowthCampaign extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'title',
        'domain',
        'objective',
        'source_identifier',
        'competitor_sources',
        'baseline_value',
        'current_value',
        'target_gain',
        'duration_days',
        'start_date',
        'end_date',
        'status',
        'last_synced_at',
    ];

    protected $casts = [
        'competitor_sources' => 'array',
        'baseline_value'     => 'float',
        'current_value'      => 'float',
        'target_gain'        => 'float',
        'duration_days'      => 'integer',
        'start_date'         => 'date:Y-m-d',
        'end_date'           => 'date:Y-m-d',
        'last_synced_at'     => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function snapshots()
    {
        return $this->hasMany(GrowthSnapshot::class, 'campaign_id')->orderBy('snapshot_date', 'asc');
    }
}
