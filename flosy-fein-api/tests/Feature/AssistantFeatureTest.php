<?php

namespace Tests\Feature;

use App\Models\Installment;
use App\Models\InstallmentPayment;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AssistantFeatureTest extends TestCase
{
    use RefreshDatabase;

    private function createUser(array $overrides = []): User
    {
        return User::create(array_merge([
            'name' => 'يوسف',
            'email' => 'youssef_' . uniqid() . '@vanta.test',
            'password' => bcrypt('password123'),
            'salary_amount' => 15000,
            'salary_day' => 25,
        ], $overrides));
    }

    public function test_account_aware_queries_and_what_if_simulator(): void
    {
        $user = $this->createUser();
        Sanctum::actingAs($user);

        $inst = Installment::create([
            'user_id' => $user->id,
            'title' => 'قسط اللابتوب',
            'amount' => 1200,
            'type' => 'one_time',
            'start_date' => Carbon::today()->addDays(2)->toDateString(),
        ]);
        InstallmentPayment::create([
            'installment_id' => $inst->id,
            'due_date' => Carbon::today()->addDays(2)->toDateString(),
            'status' => 'upcoming',
        ]);

        // 1. استعلام: عليا كام النهاردة؟
        $dueRes = $this->postJson('/api/assistant/chat', [
            'message' => 'عليا كام النهاردة؟',
        ]);
        $dueRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'account_due');
        $this->assertStringContainsString('1,200', $dueRes->json('data.reply'));
        $this->assertNotEmpty($dueRes->json('data.thinking_steps'));

        // 2. محاكاة الصرف: لو اشتريت حاجة بـ 500 جنيه
        $whatIfRes = $this->postJson('/api/assistant/chat', [
            'message' => 'لو اشتريت حاجة بـ 500 جنيه هيحصل إيه؟',
        ]);
        $whatIfRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'what_if_spend');
        $this->assertStringContainsString('500', $whatIfRes->json('data.reply'));
    }

    public function test_conversational_plan_builder_with_context_adjustment_and_permission_execution(): void
    {
        $user = $this->createUser();
        Sanctum::actingAs($user);

        // 1. طلب خطة بالكلام
        $draftRes = $this->postJson('/api/assistant/chat', [
            'message' => 'عايز أعمل خطة أتعلم برمجة في 20 يوم',
        ]);
        $draftRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'plan_create_draft')
            ->assertJsonPath('data.permission_action.type', 'create_goal')
            ->assertJsonPath('data.permission_action.payload.domain', 'coding');

        // 2. تعديل المدة في سياق المحادثة
        $ctx = $draftRes->json('data.context');
        $adjustRes = $this->postJson('/api/assistant/chat', [
            'message' => 'خليها 10 أيام',
            'context' => $ctx,
        ]);
        $adjustRes->assertStatus(200)
            ->assertJsonPath('data.permission_action.type', 'create_goal');
        $this->assertStringContainsString('10 يوم', $adjustRes->json('data.permission_action.summary'));

        // 3. منح الإذن للتنفيذ الفعلي
        $execRes = $this->postJson('/api/assistant/execute', [
            'type' => 'create_goal',
            'payload' => $adjustRes->json('data.permission_action.payload'),
        ]);
        $execRes->assertStatus(200)
            ->assertJsonPath('data.redirect_href', '/plan');

        $this->assertDatabaseHas('goals', [
            'user_id' => $user->id,
            'domain' => 'coding',
            'status' => 'active',
        ]);

        // 4. سؤال: وصلت لفين في هدفي؟
        $statusRes = $this->postJson('/api/assistant/chat', [
            'message' => 'وصلت لفين في هدفي؟',
        ]);
        $statusRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'plan_status');
        $this->assertStringContainsString('0 من', $statusRes->json('data.reply'));
    }

    public function test_expense_draft_respects_max_amount_and_permission_execution(): void
    {
        $user = $this->createUser();
        Sanctum::actingAs($user);

        // 1. مبلغ أكبر من الحد الأقصى يُرفض قبل الإذن
        $tooBig = $this->postJson('/api/assistant/chat', [
            'message' => 'صرفت 1000000000 جنيه',
        ]);
        $tooBig->assertStatus(200)
            ->assertJsonPath('data.permission_action', null);
        $this->assertStringContainsString('999,999,999.99', $tooBig->json('data.reply'));

        // 2. مبلغ صحيح يطلع كارت إذن ثم يتنفذ
        $draft = $this->postJson('/api/assistant/chat', [
            'message' => 'صرفت 85 جنيه كافيه',
        ]);
        $draft->assertStatus(200)
            ->assertJsonPath('data.permission_action.type', 'create_expense')
            ->assertJsonPath('data.permission_action.payload.category', 'food');

        $exec = $this->postJson('/api/assistant/execute', [
            'type' => 'create_expense',
            'payload' => $draft->json('data.permission_action.payload'),
        ]);
        $exec->assertStatus(200);
        $this->assertDatabaseHas('expenses', [
            'user_id' => $user->id,
            'amount' => 85.00,
            'category' => 'food',
        ]);
    }

    public function test_conversational_greetings_identity_and_thanks_reply_naturally(): void
    {
        $user = $this->createUser(['name' => 'يوسف']);
        Sanctum::actingAs($user);

        $greet = $this->postJson('/api/assistant/chat', ['message' => 'اهلا']);
        $greet->assertStatus(200)->assertJsonPath('data.intent', 'greeting');
        $this->assertStringContainsString('يوسف', $greet->json('data.reply'));

        $how = $this->postJson('/api/assistant/chat', ['message' => 'كيف حالك']);
        $how->assertStatus(200)->assertJsonPath('data.intent', 'greeting');

        $who = $this->postJson('/api/assistant/chat', ['message' => 'اسمك اي']);
        $who->assertStatus(200)->assertJsonPath('data.intent', 'identity');
        $this->assertStringContainsString('VANTA', $who->json('data.reply'));

        $thx = $this->postJson('/api/assistant/chat', ['message' => 'شكرا']);
        $thx->assertStatus(200)->assertJsonPath('data.intent', 'thanks');
    }
}
