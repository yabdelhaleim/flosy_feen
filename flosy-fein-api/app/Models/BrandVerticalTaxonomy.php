<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BrandVerticalTaxonomy extends Model
{
    use HasFactory;

    protected $fillable = [
        'slug',
        'name_ar',
        'name_en',
        'keywords_json',
        'preferred_formats_json',
        'min_p25_views',
        'is_active',
    ];

    protected $casts = [
        'keywords_json'          => 'array',
        'preferred_formats_json' => 'array',
        'min_p25_views'          => 'integer',
        'is_active'              => 'boolean',
    ];
}
