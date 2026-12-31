<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Profile\UpdateProfileRequest;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshotArchive;
use App\Models\Goal;
use App\Models\GoalReward;
use App\Models\GoalTask;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ProfileController extends Controller
{
    public function show(Request $request)
    {
        return response()->json([
            'status' => 'success',
            'data'   => $request->user(),
        ]);
    }

    public function update(UpdateProfileRequest $request)
    {
        $user = $request->user();
        $user->update($request->validated());

        return response()->json([
            'status'  => 'success',
            'message' => 'تم تحديث البيانات بنجاح',
            'data'    => $user,
        ]);
    }

    /**
     * تصدير كل بيانات المستخدم كـ JSON (المصروفات، الأقساط، الأهداف، المهام، المكافآت)
     */
    public function exportData(Request $request)
    {
        $user = $request->user();

        return response()->json([
            'status' => 'success',
            'data' => [
                'exported_at'  => now()->toIso8601String(),
                'user'         => [
                    'id'            => $user->id,
                    'name'          => $user->name,
                    'email'         => $user->email,
                    'salary_amount' => (float) $user->salary_amount,
                    'salary_day'    => $user->salary_day,
                ],
                'expenses'     => $user->expenses()->orderBy('date', 'desc')->get(),
                'installments' => $user->installments()->with('payments')->get(),
                'goals'        => Goal::where('user_id', $user->id)->with('tasks')->get(),
                'rewards'      => GoalReward::where('user_id', $user->id)->get(),
            ],
        ]);
    }

    /**
     * حذف الحساب نهائياً بعد كتابة كلمة "احذف"
     */
    public function destroyAccount(Request $request)
    {
        $validated = $request->validate([
            'confirmation' => 'required|string|in:احذف',
        ], [
            'confirmation.required' => 'اكتب كلمة "احذف" للتأكيد',
            'confirmation.in'       => 'اكتب كلمة "احذف" بالضبط لتأكيد حذف الحساب نهائياً',
        ]);

        $user = $request->user();

        DB::transaction(function () use ($user) {
            if (Schema::hasTable('content_metric_snapshots_archive') && Schema::hasTable('content_items')) {
                $itemIds = ContentItem::where('user_id', $user->id)->pluck('id');
                if ($itemIds->isNotEmpty()) {
                    ContentMetricSnapshotArchive::whereIn('content_item_id', $itemIds)->delete();
                }
            }
            GoalTask::where('user_id', $user->id)->delete();
            Goal::where('user_id', $user->id)->delete();
            GoalReward::where('user_id', $user->id)->delete();
            $user->expenses()->delete();
            $user->installments()->delete();
            $user->tokens()->delete();
            $user->delete();
        });

        return response()->json([
            'status'  => 'success',
            'message' => 'تم حذف الحساب وجميع البيانات نهائياً',
        ]);
    }
}
