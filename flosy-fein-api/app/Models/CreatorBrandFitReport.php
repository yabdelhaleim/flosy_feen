<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CreatorBrandFitReport extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'vertical_slug',
        'platform',
        'fit_score',
        'p25_stable_views',
        'commercial_tier',
        'confidence_score',
        'has_oauth_demographics',
        'is_active_paid_offer',
        'reasons_json',
    ];

    protected $casts = [
        'fit_score'              => 'float',
        'p25_stable_views'       => 'integer',
        'confidence_score'       => 'integer',
        'has_oauth_demographics' => 'boolean',
        'is_active_paid_offer'   => 'boolean',
        'reasons_json'           => 'array',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
