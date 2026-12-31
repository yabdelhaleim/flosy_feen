<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CreatorIntelligenceProfile extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'platform',
        'format',
        'baseline_median_views',
        'baseline_mad_log',
        'calibrated_weights_json',
        'evidence_counts_json',
        'last_calibrated_at',
    ];

    protected $casts = [
        'baseline_median_views'   => 'integer',
        'baseline_mad_log'        => 'float',
        'calibrated_weights_json' => 'array',
        'evidence_counts_json'    => 'array',
        'last_calibrated_at'      => 'datetime',
    ];
}
