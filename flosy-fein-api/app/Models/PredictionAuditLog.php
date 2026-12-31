<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PredictionAuditLog extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'predictor_type',
        'status',
        'sample_size',
        'required_sample',
        'mae_score',
        'baseline_mae',
        'prediction_payload_json',
    ];

    protected $casts = [
        'sample_size'             => 'integer',
        'required_sample'         => 'integer',
        'mae_score'               => 'float',
        'baseline_mae'            => 'float',
        'prediction_payload_json' => 'array',
    ];
}
