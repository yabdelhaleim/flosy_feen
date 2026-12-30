<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AssistantMessage extends Model
{
    protected $fillable = [
        'user_id',
        'role',
        'message',
        'intent',
        'thinking_steps',
        'meta',
    ];

    protected $casts = [
        'thinking_steps' => 'array',
        'meta' => 'array',
    ];
}
