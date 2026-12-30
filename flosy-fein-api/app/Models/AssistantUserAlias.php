<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AssistantUserAlias extends Model
{
    protected $fillable = [
        'user_id',
        'alias_normalized',
        'category',
        'hits_count',
    ];
}
