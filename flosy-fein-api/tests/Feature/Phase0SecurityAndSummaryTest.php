<?php

namespace Tests\Feature;

use App\Models\Installment;
use App\Models\InstallmentPayment;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase0SecurityAndSummaryTest extends TestCase
{
    use RefreshDatabase;

    private function createUser(array $overrides = []): User
    {
        return User::create(array_merge([
            'name' => 'أحمد علي',
            'email' => 'ahmed_' . uniqid() . '@vanta.test',
            'password' => bcrypt('password123'),
            'salary_amount' => 15000,
            'salary_day' => 25,
        ], $overrides));
    }

    public function test_amount_bounds_and_arabic_errors_and_past_installment_rejected(): void
    {
        $user = $this->createUser();
        Sanctum::actingAs($user);

        // 1. 1,000,000,000 يجب أن يرفض برسالة عربية بدون تسريب SQL
        $tooBig = $this->postJson('/api/expenses', [
            'title' => 'مصروف ضخم',
            'amount' => 1000000000,
            'category' => 'other',
            'date' => Carbon::today()->toDateString(),
        ]);
        $tooBig->assertStatus(422)
            ->assertJsonValidationErrors(['amount']);
        $this->assertStringNotContainsString('SQLSTATE', $tooBig->getContent());
        $this->assertStringNotContainsString('user_id', $tooBig->getContent());

        // 2. 100000000 و 123456789 تُحفظ بالكامل بدون فقدان أي رقم
        $res1 = $this->postJson('/api/expenses', [
            'title' => 'مبلغ 100 مليون',
            'amount' => 100000000,
            'category' => 'other',
            'date' => Carbon::today()->toDateString(),
        ]);
        $res1->assertStatus(201);
        $this->assertSame('100000000.00', number_format((float) $res1->json('data.amount'), 2, '.', ''));

        $res2 = $this->postJson('/api/expenses', [
            'title' => 'مبلغ 9 أرقام',
            'amount' => 123456789,
            'category' => 'other',
            'date' => Carbon::today()->toDateString(),
        ]);
        $res2->assertStatus(201);
        $this->assertSame('123456789.00', number_format((float) $res2->json('data.amount'), 2, '.', ''));

        // 3. 999,999,999.99 يُقبل ويُحفظ بدقة
        $maxValid = $this->postJson('/api/expenses', [
            'title' => 'أقصى مبلغ',
            'amount' => 999999999.99,
            'category' => 'other',
            'date' => Carbon::today()->toDateString(),
        ]);
        $maxValid->assertStatus(201);
        $this->assertSame('999999999.99', number_format((float) $maxValid->json('data.amount'), 2, '.', ''));

        // 3. تاريخ استحقاق فات في القسط يُرفض
        $pastInst = $this->postJson('/api/installments', [
            'title' => 'قسط قديم',
            'amount' => 500,
            'type' => 'one_time',
            'start_date' => Carbon::yesterday()->toDateString(),
        ]);
        $pastInst->assertStatus(422)
            ->assertJsonValidationErrors(['start_date']);
    }

    public function test_unified_summary_endpoint_and_derived_overdue_status(): void
    {
        $user = $this->createUser(['salary_amount' => 15000, 'salary_day' => 25]);
        Sanctum::actingAs($user);

        $inst = Installment::create([
            'user_id' => $user->id,
            'title' => 'قسط الموبايل',
            'amount' => 1200,
            'type' => 'one_time',
            'start_date' => Carbon::today()->subDays(4)->toDateString(),
        ]);

        // حتى لو الحالة محفوظة upcoming، الدفع الفعلي مشتق من paid_at و due_date
        InstallmentPayment::create([
            'installment_id' => $inst->id,
            'due_date' => Carbon::today()->subDays(4)->toDateString(),
            'status' => 'upcoming',
            'paid_at' => null,
        ]);

        $overdueRes = $this->getJson('/api/installments?status=overdue');
        $overdueRes->assertStatus(200);
        $this->assertCount(1, $overdueRes->json('data.0.payments'));
        $this->assertSame('overdue', $overdueRes->json('data.0.payments.0.status'));

        $summaryRes = $this->getJson('/api/summary');
        $summaryRes->assertStatus(200)
            ->assertJsonPath('data.salary.amount', 15000)
            ->assertJsonPath('data.installments.overdue_total', 1200)
            ->assertJsonPath('data.today_tasks.total', 0);
    }

    public function test_account_export_and_deletion_with_arabic_confirmation(): void
    {
        $user = $this->createUser();
        Sanctum::actingAs($user);

        $export = $this->getJson('/api/account/export');
        $export->assertStatus(200)
            ->assertJsonStructure(['data' => ['exported_at', 'user', 'expenses', 'installments', 'goals', 'rewards']]);

        $badDelete = $this->deleteJson('/api/account', ['confirmation' => 'delete']);
        $badDelete->assertStatus(422);

        $goodDelete = $this->deleteJson('/api/account', ['confirmation' => 'احذف']);
        $goodDelete->assertStatus(200);
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_goal_tasks_count_and_completion_percentage_are_unified_across_endpoints(): void
    {
        $user = $this->createUser();
        Sanctum::actingAs($user);

        $createRes = $this->postJson('/api/goals', [
            'title' => 'إطلاق تطبيقي',
            'domain' => 'coding',
            'total_hours' => 10,
            'daily_minutes' => 30,
            'start_date' => Carbon::today()->toDateString(),
            'deadline' => Carbon::today()->addDays(9)->toDateString(),
        ]);
        $createRes->assertStatus(201)
            ->assertJsonPath('data.completion_percentage', 0)
            ->assertJsonPath('data.completed_tasks_count', 0);

        $goalId = $createRes->json('data.id');
        $tasksCount = $createRes->json('data.tasks_count');
        $firstTaskId = $createRes->json('data.tasks.0.id');
        $this->assertGreaterThan(0, $tasksCount);

        $summaryBefore = $this->getJson('/api/summary');
        $summaryBefore->assertStatus(200)
            ->assertJsonPath('data.active_goal.tasks_count', $tasksCount)
            ->assertJsonPath('data.active_goal.completed_tasks_count', 0)
            ->assertJsonPath('data.active_goal.completion_percentage', 0);

        // إكمال أول مهمة والتحقق من تطابق النسبة والعدد في كل النقاط
        $this->patchJson("/api/goal-tasks/{$firstTaskId}/complete")->assertStatus(200);

        $expectedPct = (int) round((1 / $tasksCount) * 100);
        $this->getJson("/api/goals/{$goalId}")
            ->assertStatus(200)
            ->assertJsonPath('data.goal.tasks_count', $tasksCount)
            ->assertJsonPath('data.goal.completed_tasks_count', 1)
            ->assertJsonPath('data.goal.completion_percentage', $expectedPct);

        $this->getJson('/api/summary')
            ->assertStatus(200)
            ->assertJsonPath('data.active_goal.tasks_count', $tasksCount)
            ->assertJsonPath('data.active_goal.completed_tasks_count', 1)
            ->assertJsonPath('data.active_goal.completion_percentage', $expectedPct);
    }
}
