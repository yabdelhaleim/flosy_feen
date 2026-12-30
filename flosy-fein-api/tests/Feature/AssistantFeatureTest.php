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

    public function test_fuzzy_typos_active_learning_negative_feedback_and_aliases(): void
    {
        $user = $this->createUser(['salary_amount' => 15000]);
        Sanctum::actingAs($user);

        // 1. التسامح الإملائي وتكرار الحروف ("اهلاااا" و "اقصاط")
        $elongated = $this->postJson('/api/assistant/chat', ['message' => 'اهلاااا']);
        $elongated->assertStatus(200)->assertJsonPath('data.intent', 'greeting');

        $typoDue = $this->postJson('/api/assistant/chat', ['message' => 'علي اقصاط الشهر ده']);
        $typoDue->assertStatus(200)->assertJsonPath('data.intent', 'account_due');

        // 2. التعلّم النشط من جملة جديدة ("الميزانية اتشقلبت خالص")
        $unknown = $this->postJson('/api/assistant/chat', ['message' => 'الميزانية اتشقلبت خالص']);
        $unknown->assertStatus(200)->assertJsonPath('data.intent', 'out_of_domain');
        $this->assertNotEmpty($unknown->json('data.clarify_options'));

        // تعليم المساعد أن الجملة معناها root_cause_budget
        $teach = $this->postJson('/api/assistant/learn', [
            'phrase' => 'الميزانية اتشقلبت خالص',
            'intent' => 'root_cause_budget',
        ]);
        $teach->assertStatus(200)->assertJsonPath('data.intent', 'root_cause_budget');

        // المرة التالية يفهمها تلقائياً من الذاكرة المكتسبة بدون تعلّم!
        $learnedAgain = $this->postJson('/api/assistant/chat', ['message' => 'الميزانية اتشقلبت خالص']);
        $learnedAgain->assertStatus(200)->assertJsonPath('data.intent', 'root_cause_budget');
        $this->assertGreaterThanOrEqual(80, $learnedAgain->json('data.confidence'));

        // 3. قاموس أماكن الصرف الشخصية (عم سعيد -> food)
        $newPlace = $this->postJson('/api/assistant/chat', ['message' => 'صرفت 60 جنيه عند عم سعيد']);
        $newPlace->assertStatus(200)
            ->assertJsonPath('data.alias_prompt.alias', 'عم سعيد');

        $teachAlias = $this->postJson('/api/assistant/learn', [
            'alias' => 'عم سعيد',
            'category' => 'food',
            'phrase' => 'صرفت 60 جنيه عند عم سعيد',
        ]);
        $teachAlias->assertStatus(200)
            ->assertJsonPath('data.permission_action.payload.category', 'food');

        // المرة القادمة يتعرف على "عم سعيد" كأكل أوتوماتيك!
        $nextVisit = $this->postJson('/api/assistant/chat', ['message' => 'دفعت 45 جنيه ل عم سعيد']);
        $nextVisit->assertStatus(200)
            ->assertJsonPath('data.permission_action.type', 'create_expense')
            ->assertJsonPath('data.permission_action.payload.category', 'food');

        // 4. حفظ سجل المحادثات في GET /api/assistant/history
        $historyRes = $this->getJson('/api/assistant/history');
        $historyRes->assertStatus(200);
        $this->assertGreaterThanOrEqual(4, count($historyRes->json('data')));
    }

    public function test_root_cause_variance_and_follow_up_carryover(): void
    {
        $user = $this->createUser(['salary_amount' => 15000]);
        Sanctum::actingAs($user);

        // إضافة مصروف أكل 1200 ومواصلات 300 في الفترة المالية الحالية
        $this->postJson('/api/expenses', [
            'title' => 'سوبر ماركت',
            'amount' => 1200,
            'category' => 'food',
            'date' => Carbon::today()->toDateString(),
        ])->assertStatus(201);

        $this->postJson('/api/expenses', [
            'title' => 'بنزين',
            'amount' => 300,
            'category' => 'transport',
            'date' => Carbon::today()->toDateString(),
        ])->assertStatus(201);

        // سؤال تحليل السبب: ليه فاضلي قليل؟
        $rootRes = $this->postJson('/api/assistant/chat', ['message' => 'ليه فاضلي قليل؟']);
        $rootRes->assertStatus(200)->assertJsonPath('data.intent', 'root_cause_budget');
        $this->assertStringContainsString('أكل', $rootRes->json('data.reply'));
        $this->assertStringContainsString('1,200', $rootRes->json('data.reply'));

        // سؤال تصنيف ثم متابعة قصيرة
        $foodRes = $this->postJson('/api/assistant/chat', ['message' => 'صرفت كام في الأكل؟']);
        $foodRes->assertStatus(200)->assertJsonPath('data.intent', 'spending_analysis');
        $this->assertStringContainsString('1,200', $foodRes->json('data.reply'));

        $followRes = $this->postJson('/api/assistant/chat', [
            'message' => 'طب والمواصلات؟',
            'context' => $foodRes->json('data.context'),
        ]);
        $followRes->assertStatus(200)->assertJsonPath('data.intent', 'spending_analysis');
        $this->assertStringContainsString('300', $followRes->json('data.reply'));
    }

    public function test_human_strategic_advisory_for_non_tech_programming_and_brand_deals(): void
    {
        $user = $this->createUser(['salary_amount' => 15000]);
        Sanctum::actingAs($user);

        // الصياغة البشرية الدقيقة: محتوى برمجة بدون تيكنيكال + كاتجوري لشركات الإعلانات والديل
        $stratRes = $this->postJson('/api/assistant/chat', [
            'message' => 'انا عايز اعمل محتوي عن البرمجه بس مش عايز اتكلم تيكنيكال وعايز احدد كاتجري مطلوب علشان شركات الاعلانات تصنفني واوصل لديل براندنج',
        ]);
        $stratRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'strategic_brand_niche')
            ->assertJsonPath('data.permission_action.type', 'create_goal');

        $reply = $stratRes->json('data.reply');
        $this->assertStringContainsString('بدون كلام تيكنيكال', $reply);
        $this->assertStringContainsString('ملف تعريفي مختصر بأرقامك للرعايات', $reply);
        $this->assertStringContainsString('بناء المشاريع بدون كود', $reply);

        // السؤال التكميلي: إيه اللي ناقص عندي عشان شركات البراندنج تمضي معايا؟
        $gapRes = $this->postJson('/api/assistant/chat', [
            'message' => 'عايز اجيب شركات براندنج تمضي معايا قولي اعمل كده ازاي وايه اللي ناقص عندي',
        ]);
        $gapRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'strategic_brand_niche');
        $this->assertStringContainsString('اللي ناقصك', $gapRes->json('data.reply'));

        // إنشاء هدف أول ثم هدف ثانٍ: الهدف الأول يُؤرشف ومهامه لا تظهر في مهمة النهاردة
        $this->postJson('/api/goals', [
            'title' => 'هدف قديم',
            'domain' => 'coding',
            'total_hours' => 5,
            'daily_minutes' => 30,
            'start_date' => Carbon::today()->toDateString(),
            'deadline' => Carbon::today()->addDays(4)->toDateString(),
        ])->assertStatus(201);

        // الموافقة على تحويل خطة الجاهزية إلى خطتي
        $this->postJson('/api/assistant/execute', [
            'type' => 'create_goal',
            'payload' => $stratRes->json('data.permission_action.payload'),
        ])->assertStatus(200)->assertJsonPath('data.redirect_href', '/plan');

        $this->getJson('/api/summary')
            ->assertStatus(200)
            ->assertJsonPath('data.today_tasks.total', 1);

        // مسح سجل المحادثة عبر DELETE /api/assistant/history
        $this->deleteJson('/api/assistant/history')->assertStatus(200);
        $this->assertCount(0, $this->getJson('/api/assistant/history')->json('data'));
    }

    public function test_word_numbers_multi_intent_time_resolver_burn_rate_recurring_and_mutations(): void
    {
        $user = $this->createUser(['salary_amount' => 15000, 'salary_day' => 25]);
        Sanctum::actingAs($user);

        // 1. الأرقام بالحروف العامية: ميتين جنيه كافيه
        $wordNumRes = $this->postJson('/api/assistant/chat', ['message' => 'صرفت ميتين جنيه كافيه']);
        $wordNumRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'expense_draft')
            ->assertJsonPath('data.permission_action.payload.amount', 200);

        // 2. جملة مركبة (Multi-Intent): سجل 80 جنيه اوبر وقولي فاضلي كام النهاردة
        $multiRes = $this->postJson('/api/assistant/chat', [
            'message' => 'سجل 80 جنيه اوبر وقولي فاضلي كام النهاردة',
        ]);
        $multiRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'multi_intent')
            ->assertJsonPath('data.permission_action.type', 'create_expense')
            ->assertJsonPath('data.permission_action.payload.amount', 80);
        $this->assertStringContainsString('فاضل لك النهاردة', $multiRes->json('data.reply'));

        // 3. الزمن المرن (امبارح) + كشف المتكرر في شهرين
        $this->postJson('/api/expenses', [
            'title' => 'باقة نت',
            'amount' => 250,
            'category' => 'bills',
            'date' => Carbon::yesterday()->toDateString(),
        ])->assertStatus(201);

        $this->postJson('/api/expenses', [
            'title' => 'باقة نت',
            'amount' => 250,
            'category' => 'bills',
            'date' => Carbon::today()->subDays(35)->toDateString(),
        ])->assertStatus(201);

        $yesterdayRes = $this->postJson('/api/assistant/chat', ['message' => 'صرفت كام امبارح؟']);
        $yesterdayRes->assertStatus(200)->assertJsonPath('data.intent', 'spending_analysis');
        $this->assertStringContainsString('250.00', $yesterdayRes->json('data.reply'));

        $recRes = $this->postJson('/api/assistant/chat', ['message' => 'ايه المصاريف المتكررة كل شهر؟']);
        $recRes->assertStatus(200)->assertJsonPath('data.intent', 'recurring_check');
        $this->assertStringContainsString('باقة نت', $recRes->json('data.reply'));

        // 4. توقع معدل الصرف (Burn Rate)
        $burnRes = $this->postJson('/api/assistant/chat', ['message' => 'المرتب هيكفي امتي بمعدل الصرف؟']);
        $burnRes->assertStatus(200)->assertJsonPath('data.intent', 'burn_rate');

        // 5. التعديل والحذف المرجعي (Reference Resolution)
        $updDraft = $this->postJson('/api/assistant/chat', ['message' => 'عدّل آخر مصروف لـ 320']);
        $updDraft->assertStatus(200)->assertJsonPath('data.permission_action.type', 'update_expense');

        $this->postJson('/api/assistant/execute', [
            'type' => 'update_expense',
            'payload' => $updDraft->json('data.permission_action.payload'),
        ])->assertStatus(200);
        $this->assertDatabaseHas('expenses', ['title' => 'باقة نت', 'amount' => 320.00]);

        $delDraft = $this->postJson('/api/assistant/chat', ['message' => 'امسح آخر مصروف']);
        $delDraft->assertStatus(200)->assertJsonPath('data.permission_action.type', 'delete_expense');

        $this->postJson('/api/assistant/execute', [
            'type' => 'delete_expense',
            'payload' => $delDraft->json('data.permission_action.payload'),
        ])->assertStatus(200);
    }

    public function test_brainstorming_idea_critique_does_not_hijack_pending_plan_and_handles_pushback(): void
    {
        $user = $this->createUser(['salary_amount' => 15000, 'salary_day' => 25]);
        Sanctum::actingAs($user);

        // 1. نبدأ بسؤال استراتيجي يولد pending_action لخطة جديدة
        $stratRes = $this->postJson('/api/assistant/chat', [
            'message' => 'عايز اجيب شركات براندنج تمضي معايا اعمل كده ازاي',
        ]);
        $stratRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'strategic_brand_niche')
            ->assertJsonPath('data.permission_action.type', 'create_goal');

        $pendingAction = $stratRes->json('data.permission_action');

        // 2. المستخدم يدردش ويطرح فورمات محتوى وفيه كلمة "يوم" واسم التطبيق vanta
        $ideaMessage = 'طب اي رايك في فورمات انا مبرمج وقررت اقدم كونتينت بس مش هشرح تيكنيكال البرمجه اسلوب حيا بيتعاش اساسها البرومبلم سولفنج حل المشاكل هنعمل برامج نحل بيها مشاكل بتقابلني في يوم والي بيقابلني اكيد بيقابلكو فاهم واتكلم عنك مثلا برنامج vanta اي رايك';
        $critiqueRes = $this->postJson('/api/assistant/chat', [
            'message' => $ideaMessage,
            'context' => [
                'pending_action' => $pendingAction,
            ],
        ]);

        $critiqueRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique')
            ->assertJsonPath('data.permission_action', null);

        $critiqueReply = $critiqueRes->json('data.reply');
        $this->assertStringNotContainsString('عدّلت المسودة', $critiqueReply);
        $this->assertStringContainsString('تقييم', $critiqueReply);

        $nextContext = $critiqueRes->json('data.context');
        $this->assertSame($ideaMessage, $nextContext['last_idea_text'] ?? null);

        // 3. متابعة مع سياق last_idea_text
        $pushbackMessage = 'انا بدردش معاك ده اقتراح عايزك تقولي كويس ولا لا';
        $pushbackWithCtx = $this->postJson('/api/assistant/chat', [
            'message' => $pushbackMessage,
            'context' => $nextContext,
        ]);
        $pushbackWithCtx->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique')
            ->assertJsonPath('data.permission_action', null);
        $this->assertStringContainsString('تقييم', $pushbackWithCtx->json('data.reply'));

        // 4. متابعة بدون last_idea_text في الـ context للتحقق من استرجاع الفكرة من DB (AssistantMessage)
        $pushbackDbFallback = $this->postJson('/api/assistant/chat', [
            'message' => $pushbackMessage,
            'context' => [],
        ]);
        $pushbackDbFallback->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique')
            ->assertJsonPath('data.permission_action', null);
        $this->assertStringContainsString('تقييم', $pushbackDbFallback->json('data.reply'));
        $this->assertStringNotContainsString('مقدرتش أربط', $pushbackDbFallback->json('data.reply'));
    }

    public function test_reply_to_message_dialogue_offer_and_anaphora_resolution(): void
    {
        $otherUser = $this->createUser(['salary_amount' => 10000, 'salary_day' => 1]);
        $otherMsg = \App\Models\AssistantMessage::create([
            'user_id' => $otherUser->id,
            'role' => 'user',
            'message' => 'رسالة سرية لمستخدم آخر',
        ]);

        $user = $this->createUser(['salary_amount' => 15000, 'salary_day' => 25]);
        Sanctum::actingAs($user);

        // 1. إرسال الفورمات والحصول على pending_offer + user_message_id + message_id
        $ideaMessage = 'طب اي رايك في فورمات انا مبرمج وقررت اقدم كونتينت بس مش هشرح تيكنيكال البرمجه اسلوب حيا بيتعاش هنعمل برامج نحل بيها مشاكل يوميه واتكلم عن تطبيق vanta';
        $first = $this->postJson('/api/assistant/chat', ['message' => $ideaMessage]);
        $first->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique')
            ->assertJsonPath('data.context.pending_offer.type', 'brainstorm_episodes');

        $botMsgId = (int) $first->json('data.message_id');
        $userMsgId = (int) $first->json('data.user_message_id');
        $ctx1 = $first->json('data.context');
        $this->assertGreaterThan(0, $botMsgId);
        $this->assertGreaterThan(0, $userMsgId);

        // 2. رفض العرض المفتوح بجملة فيها نفي وكلمة "افكار": لا يجب أن يدخل studio_research أبداً!
        $rejectRes = $this->postJson('/api/assistant/chat', [
            'message' => 'لا مفيش نطلع سوا ٣ افكار',
            'context' => $ctx1,
        ]);
        $rejectRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique');
        $this->assertStringNotContainsString('5 أخطاء بتدمر مستقبلك', $rejectRes->json('data.reply'));
        $this->assertStringContainsString('الفورمات', $rejectRes->json('data.reply'));
        $ctxAfterReject = $rejectRes->json('data.context');
        $this->assertArrayNotHasKey('pending_offer', $ctxAfterReject ?? []);

        // 3. الإشارة المرجعية للخلف: "انا بتكلم علي الفورمات الي قلته" (لا يرجع سؤال "احكيلي الفكرة" ولا بحث)
        $anaphoraRes = $this->postJson('/api/assistant/chat', [
            'message' => 'انا بتكلم علي الفورمات الي قلته',
            'context' => $ctxAfterReject,
        ]);
        $anaphoraRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique');
        $this->assertStringContainsString('تقييم', $anaphoraRes->json('data.reply'));
        $this->assertStringNotContainsString('احكيلي الفكرة أو الفورمات', $anaphoraRes->json('data.reply'));

        // 4. الموافقة على عرض 3 حلقات (pending_offer مفعّل بعد خطوة 3) -> يولّد 3 أفكار حلقات مخصصة للفورمات
        $ctxAfterAnaphora = $anaphoraRes->json('data.context');
        $acceptRes = $this->postJson('/api/assistant/chat', [
            'message' => 'أيوه يلا طلعهم',
            'context' => $ctxAfterAnaphora,
        ]);
        $acceptRes->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique');
        $this->assertStringContainsString('٣ أفكار حلقات', $acceptRes->json('data.reply'));
        $this->assertStringContainsString('VANTA', $acceptRes->json('data.reply'));

        // 5. الرد (Reply) على رسالة المساعد وشرح النقطة التانية
        $replyPoint = $this->postJson('/api/assistant/chat', [
            'message' => 'وضح النقطة التانية أكتر',
            'reply_to_message_id' => $botMsgId,
            'context' => $ctx1,
        ]);
        $replyPoint->assertStatus(200)
            ->assertJsonPath('data.intent', 'idea_critique');
        $this->assertStringContainsString('النقطة اللي شاورت عليها', $replyPoint->json('data.reply'));
        $this->assertStringContainsString('إلغاء التعقيد التقني', $replyPoint->json('data.reply'));

        // التحقق من حفظ replyTo في السجل + حماية IDOR من ربط رسالة مستخدم آخر
        $idorAttempt = $this->postJson('/api/assistant/chat', [
            'message' => 'عليا كام النهاردة؟',
            'reply_to_message_id' => $otherMsg->id,
        ]);
        $idorAttempt->assertStatus(200)
            ->assertJsonPath('data.intent', 'account_due');

        $history = $this->getJson('/api/assistant/history')->assertStatus(200)->json('data');
        $repliedUserEntries = array_values(array_filter($history, fn ($m) => !empty($m['replyTo'])));
        $this->assertCount(1, $repliedUserEntries);
        $this->assertSame((string) $botMsgId, $repliedUserEntries[0]['replyTo']['id']);
    }
}
