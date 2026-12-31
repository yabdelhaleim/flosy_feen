<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ActiveAdOpportunity extends Model
{
    use HasFactory;

    protected $fillable = [
        'brand_name',
        'vertical_slug',
        'campaign_title',
        'platform',
        'min_p25_views',
        'required_tier',
        'payout_model',
        'payout_display',
        'destination_url',
        'source_provider',
        'expires_at',
        'is_active',
    ];

    protected $casts = [
        'min_p25_views' => 'integer',
        'expires_at'    => 'datetime',
        'is_active'     => 'boolean',
    ];
}
