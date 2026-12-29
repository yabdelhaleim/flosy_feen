<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Goal extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'title',
        'domain',
        'total_hours',
        'daily_minutes',
        'start_date',
        'deadline',
        'target_amount',
        'saved_amount',
        'status',
    ];

    protected $casts = [
        'start_date' => 'date:Y-m-d',
        'deadline' => 'date:Y-m-d',
        'total_hours' => 'float',
        'daily_minutes' => 'integer',
        'target_amount' => 'float',
        'saved_amount' => 'float',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function tasks()
    {
        return $this->hasMany(GoalTask::class)->orderBy('scheduled_date', 'asc');
    }
}