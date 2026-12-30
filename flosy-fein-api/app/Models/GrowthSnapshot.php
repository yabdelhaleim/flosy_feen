<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GrowthSnapshot extends Model
{
    use HasFactory;

    protected $fillable = [
        'campaign_id',
        'snapshot_date',
        'metric_value',
        'daily_delta',
        'secondary_metrics',
        'coach_note',
    ];

    protected $casts = [
        'snapshot_date'     => 'date:Y-m-d',
        'metric_value'      => 'float',
        'daily_delta'       => 'float',
        'secondary_metrics' => 'array',
    ];

    public function campaign()
    {
        return $this->belongsTo(GrowthCampaign::class, 'campaign_id');
    }
}
