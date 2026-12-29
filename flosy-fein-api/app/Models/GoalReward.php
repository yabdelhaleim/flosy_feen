<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GoalReward extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'title',
        'xp_required',
        'is_claimed',
        'claimed_at',
    ];

    protected $casts = [
        'xp_required' => 'integer',
        'is_claimed' => 'boolean',
        'claimed_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}