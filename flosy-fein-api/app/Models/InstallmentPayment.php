<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;

class InstallmentPayment extends Model
{
    protected $fillable = [
        'installment_id',
        'due_date',
        'status',
        'paid_at',
    ];

    protected $casts = [
        'due_date' => 'date',
        'paid_at'  => 'datetime',
    ];

    /**
     * اشتقاق الحالة الحقيقية من البيانات (paid_at و due_date) وليس من فلاج بصري قديم
     */
    public function getComputedStatusAttribute(): string
    {
        if ($this->paid_at !== null) {
            return 'paid';
        }

        if ($this->due_date && Carbon::parse($this->due_date)->lt(Carbon::today())) {
            return 'overdue';
        }

        return 'upcoming';
    }

    public function installment()
    {
        return $this->belongsTo(Installment::class);
    }
}
