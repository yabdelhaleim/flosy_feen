<?php

namespace App\Services;

use App\Models\Installment;
use App\Models\InstallmentPayment;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class InstallmentService
{
    /**
     * جلب كل الأقساط مع دفعاتها؛ الحالة تُشتق دائماً من paid_at و due_date
     */
    public function getAll(?string $status = null)
    {
        $today = Carbon::today()->toDateString();

        $installments = Auth::user()->installments()->with(['payments' => function ($q) use ($status, $today) {
            if ($status === 'paid') {
                $q->whereNotNull('paid_at');
            } elseif ($status === 'overdue') {
                $q->whereNull('paid_at')->whereDate('due_date', '<', $today);
            } elseif ($status === 'upcoming') {
                $q->whereNull('paid_at')->whereDate('due_date', '>=', $today);
            }
            $q->orderBy('due_date', 'asc');
        }])->latest()->get();

        // توحيد حقل status المعروض في الاستجابة من البيانات الفعلية
        $installments->each(function ($inst) {
            $inst->payments->each(function ($p) {
                $p->status = $p->computed_status;
            });
        });

        return $installments;
    }

    /**
     * إضافة قسط جديد وتوليد دفعاته تلقائياً في Database Transaction
     */
    public function store(array $data): Installment
    {
        return DB::transaction(function () use ($data) {
            $installment = Auth::user()->installments()->create($data);

            $startDate = Carbon::parse($data['start_date']);

            if ($data['type'] === 'one_time') {
                $installment->payments()->create([
                    'due_date' => $startDate->toDateString(),
                    'status'   => 'upcoming',
                ]);
            } else {
                $totalMonths = (int) $data['total_installments'];
                $payments = [];

                for ($i = 0; $i < $totalMonths; $i++) {
                    $payments[] = [
                        'installment_id' => $installment->id,
                        'due_date'       => $startDate->copy()->addMonths($i)->toDateString(),
                        'status'         => 'upcoming',
                        'created_at'     => now(),
                        'updated_at'     => now(),
                    ];
                }

                InstallmentPayment::insert($payments);
            }

            return $installment->load('payments');
        });
    }

    /**
     * تسجيل دفعة معينة كـ "تم الدفع"
     */
    public function markPaymentAsPaid(Installment $installment, InstallmentPayment $payment): InstallmentPayment
    {
        if ($payment->installment_id !== $installment->id) {
            abort(404, 'الدفعة غير تابعة لهذا القسط');
        }

        $payment->update([
            'status'  => 'paid',
            'paid_at' => now(),
        ]);

        return $payment;
    }

    public function delete(Installment $installment): void
    {
        $installment->delete();
    }
}
