<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AssistantLearnedPhrase extends Model
{
    protected $fillable = [
        'user_id',
        'phrase_normalized',
        'tokens_json',
        'intent',
        'weight',
        'hits_count',
    ];

    protected $casts = [
        'tokens_json' => 'array',
    ];
}
