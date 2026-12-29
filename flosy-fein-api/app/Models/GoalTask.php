<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GoalTask extends Model
{
    use HasFactory;

    protected $fillable = [
        'goal_id',
        'user_id',
        'title',
        'duration_minutes',
        'scheduled_date',
        'status',
        'postpone_count',
        'completed_at',
        'xp_earned',
    ];

    protected $casts = [
        'scheduled_date' => 'date:Y-m-d',
        'completed_at' => 'datetime',
        'duration_minutes' => 'integer',
        'postpone_count' => 'integer',
        'xp_earned' => 'integer',
    ];

    public function goal()
    {
        return $this->belongsTo(Goal::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}