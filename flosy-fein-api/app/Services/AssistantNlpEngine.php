<?php

namespace App\Services;

use App\Models\AssistantLearnedPhrase;

class AssistantNlpEngine
{
    public const INTENT_META = [
        'greeting' => ['label' => 'ترحيب وسؤال عن الحال'],
        'identity' => ['label' => 'إيه قدرات المساعد'],
        'thanks' => ['label' => 'شكر'],
        'root_cause_budget' => ['label' => 'تحليل سبب نقص الميزانية أو زيادة الصرف'],
        'account_due' => ['label' => 'معرفة الأقساط والالتزامات المستحقة'],
        'daily_budget' => ['label' => 'حساب المسموح اليومي والباقي من المرتب'],
        'what_if_spend' => ['label' => 'حساب تأثير شراء أو مصروف قبل الدفع'],
        'spending_analysis' => ['label' => 'تحليل مصاريف الشهر والتصنيفات'],
        'expense_draft' => ['label' => 'تسجيل مصروف جديد'],
        'plan_create_draft' => ['label' => 'بناء خطة هدف جديدة'],
        'plan_status' => ['label' => 'متابعة تقدم الهدف ومهام اليوم'],
        'low_energy' => ['label' => 'اقتراح خطوة 5 دقايق لحماية الستريك'],
        'rebalance_draft' => ['label' => 'إعادة توزيع المهام المتأخرة'],
        'split_task_draft' => ['label' => 'تقسيم مهمة صعبة لـ 3 خطوات'],
        'rewards_status' => ['label' => 'رصيد نقاط XP والمكافآت'],
        'studio_research' => ['label' => 'بحث ترندات وأفكار محتوى'],
        'study_summarize' => ['label' => 'تلخيص فيديو أو درس وجدولة المراجعة'],
        'app_guide' => ['label' => 'شرح طريقة استخدام جزء في التطبيق'],
        'strategic_brand_niche' => ['label' => 'استشارة وتخطيط للمحتوى والرعايات التجارية'],
        'mutation_ref' => ['label' => 'تعديل أو حذف آخر مصروف أو مهمة'],
        'burn_rate' => ['label' => 'توقع موعد نفاد المرتب بمعدل الصرف'],
        'recurring_check' => ['label' => 'اكتشاف المصاريف المتكررة شهرياً'],
        'idea_critique' => ['label' => 'مناقشة وتقييم فكرة أو فورمات محتوى'],
    ];

    /**
     * قاموس الأوزان لكل نية (يدعم الفصحى والعامية المصرية)
     */
    private const LEXICON = [
        'greeting' => [
            'اهلا' => 45, 'مرحبا' => 45, 'السلام' => 40, 'سلام' => 30,
            'صباح' => 35, 'مساء' => 35, 'ازيك' => 45, 'عامل ايه' => 50,
            'كيف حالك' => 50, 'اخبارك' => 45, 'هاي' => 40, 'هلو' => 40,
            'احوالك' => 40, 'بخير' => 30,
        ],
        'identity' => [
            'اسمك' => 50, 'مين انت' => 55, 'انت مين' => 55, 'عرفني بنفسك' => 55,
            'تقدر تعمل' => 50, 'بتعمل ايه' => 50, 'وظيفتك' => 45, 'تساعدني في ايه' => 55,
        ],
        'thanks' => [
            'شكرا' => 50, 'تسلم' => 45, 'يعطيك العافيه' => 50, 'متشكر' => 50,
            'جزاك الله' => 50, 'ممتاز' => 30, 'حبيبي' => 30,
        ],
        'root_cause_budget' => [
            'ليه' => 22, 'سبب' => 30, 'فلوسي راحت فين' => 60, 'فلوسي فين' => 45,
            'خلصت ليه' => 55, 'فاضلي قليل' => 55, 'قليل ليه' => 55,
            'اتصرفت في ايه' => 55, 'مزود الصرف' => 50, 'رايح فين' => 40,
            'المرتب طار' => 55, 'اتزنقت' => 45,
        ],
        'account_due' => [
            'عليا كام' => 60, 'اقساط' => 40, 'قسط' => 35, 'مستحق' => 40,
            'ديون' => 40, 'التزامات' => 40, 'هدفع امتي' => 45, 'قرب' => 18,
            'متاخر عليا' => 50,
        ],
        'daily_budget' => [
            'فاضلي كام' => 55, 'اصرف كام' => 55, 'مسموح' => 45, 'جه منين' => 55,
            'مرتبي' => 35, 'معايا كام' => 50, 'رصيدي' => 45, 'متبقي' => 40,
            'الباقي' => 30, 'حساب اليوم' => 45,
        ],
        'what_if_spend' => [
            'لو اشتريت' => 55, 'لو صرفت' => 55, 'لو دفعت' => 50, 'هيحصل ايه' => 45,
            'هيبقي' => 30, 'يتبقي' => 30, 'ينفع اشتري' => 55, 'اقدر اشتري' => 50,
            'اجيب' => 20, 'تأثير' => 35, 'مقارنه' => 20,
        ],
        'spending_analysis' => [
            'صرفت كام' => 55, 'تحليل' => 35, 'اكتر يوم' => 50, 'بصرف في' => 45,
            'مصاريف' => 35, 'مصروفات' => 35, 'اعلي بند' => 55, 'مقارنه بالشهر' => 50,
            'اكل' => 20, 'مواصلات' => 20, 'تسوق' => 20, 'فواتير' => 20,
        ],
        'expense_draft' => [
            'صرفت' => 40, 'دفعت' => 35, 'سجل مصروف' => 60, 'اشتريت' => 30,
            'حط مصروف' => 55, 'جنيه' => 18, 'ج.م' => 18, 'عند' => 12,
        ],
        'plan_create_draft' => [
            'خطه' => 40, 'هدف' => 35, 'اوصل' => 35, 'اتعلم' => 35, 'احوش' => 40,
            'ادخار' => 35, 'ابدا مشروع' => 45, 'محتاج اعمل' => 35, 'عايز اعمل' => 35,
            'رتبلي خطه' => 55, 'تحدي' => 30,
        ],
        'plan_status' => [
            'وصلت لفين' => 60, 'مهامي' => 50, 'مهمتي' => 50, 'مهام النهارده' => 60,
            'تقدم' => 35, 'نسبتي' => 45, 'فاضل كام يوم' => 45, 'هدفي عامل ايه' => 55,
        ],
        'low_energy' => [
            'تعبان' => 50, 'طاقتي' => 55, 'ماليش نفس' => 55, 'مرهق' => 50,
            'زهقان' => 40, 'مش قادر' => 45, 'اصغر خطوه' => 55, '5 دقايق' => 45,
        ],
        'rebalance_draft' => [
            'رتب' => 35, 'اعاده توزيع' => 60, 'توزيع' => 40, 'فاتتني' => 55,
            'مهام متاخره' => 55, 'متراكم' => 45, 'عدّل الجدول' => 55,
        ],
        'split_task_draft' => [
            'قسم' => 45, 'مكسل' => 50, 'تقيله' => 45, 'صعبه' => 45,
            'كبيره اوي' => 45, 'كسر المماطله' => 60, 'خطوات صغيره' => 50,
        ],
        'rewards_status' => [
            'نقاط' => 45, 'مكافا' => 50, 'xp' => 50, 'هديه' => 40, 'استبدال' => 40,
        ],
        'studio_research' => [
            'ترند' => 50, 'فكره فيديو' => 55, 'افكار' => 40, 'يوتيوب' => 35,
            'سوشيال' => 45, 'محتوي' => 30, 'دور على' => 35, 'ابحث عن' => 40,
            'شورتس' => 40, 'ريلز' => 40,
        ],
        'study_summarize' => [
            'لخص' => 55, 'تلخيص' => 55, 'مذاكره' => 40, 'محاضره' => 45,
            'درس' => 35, 'كورس' => 30, 'مراجعه متباعده' => 55,
        ],
        'app_guide' => [
            'ابدا منين' => 60, 'ازاي اضيف' => 55, 'ازاي استخدم' => 55,
            'شرح' => 45, 'البرنامج بيشتغل' => 55, 'تعديل المرتب فين' => 55,
        ],
        'strategic_brand_niche' => [
            'براندنج' => 65, 'براند' => 45, 'شركات اعلانات' => 70, 'شركات' => 30,
            'تمضي' => 60, 'ديل' => 65, 'رعايات' => 65, 'رعايه' => 60, 'سبونسر' => 65,
            'كاتجري' => 60, 'كاتجوري' => 60, 'تصنفني' => 65, 'ناقص عندي' => 60,
            'ناقصني' => 55, 'تيكنيكال' => 55, 'مش عايز اتكلم' => 45, 'من غير كود' => 55,
            'محتوي عن' => 40, 'اعلانات' => 35, 'توسيع' => 30,
        ],
        'mutation_ref' => [
            'امسح اخر مصروف' => 75, 'احذف اخر مصروف' => 75, 'امسح المصروف' => 65,
            'عدّل اخر مصروف' => 75, 'عدل اخر مصروف' => 75, 'خلي اخر مبلغ' => 70,
            'بدل ما' => 40, 'اجل مهمه' => 60, 'اجل المهمه' => 60, 'لغيت' => 35,
        ],
        'burn_rate' => [
            'هيخلص امتي' => 70, 'هيخلص يوم' => 65, 'المرتب هيكفي' => 65,
            'هيكفي امتي' => 60, 'معدل الصرف' => 55, 'هتزنق امتي' => 65,
        ],
        'recurring_check' => [
            'متكرر' => 55, 'كل شهر' => 45, 'المتكرره' => 60, 'ثابته' => 45,
            'ايه اللي بيتكرر' => 70, 'مصاريف ثابته' => 65,
        ],
        'idea_critique' => [
            'اي رايك' => 70, 'ايه رايك' => 70, 'رايك' => 55, 'مقولتليش' => 60,
            'كويس ولا لا' => 75, 'كويس ولا' => 65, 'حلو ولا' => 65, 'مناسب ولا' => 60,
            'فورمات' => 65, 'بدردش' => 70, 'اقتراح' => 60, 'فكرتي' => 55,
            'الي قلته' => 70, 'اللي قلته' => 70, 'بتكلم علي' => 60, 'بتكلم على' => 60,
            'الفورمات الي' => 75, 'الفورمات اللي' => 75, 'نرجع للفورمات' => 75,
            'الاقتراح الي' => 70, 'الاقتراح اللي' => 70,
            'حل المشاكل' => 50, 'البرومبلم سولفنج' => 55, 'اسلوب حيا' => 50,
            'اتكلم عنك' => 45, 'برامج نحل' => 55,
        ],
    ];

    public function normalizeArabic(string $text): string
    {
        $western = ['0','1','2','3','4','5','6','7','8','9'];
        $eastern = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
        $text = str_replace($eastern, $western, $text);

        // إزالة التشكيل العربي
        $text = preg_replace('/[\x{064B}-\x{065F}\x{0670}]/u', '', $text) ?? $text;
        $text = mb_strtolower($text, 'UTF-8');

        // توحيد الحروف العربية
        $text = str_replace(['أ', 'إ', 'آ'], 'ا', $text);
        $text = str_replace(['ة'], 'ه', $text);
        $text = str_replace(['ى'], 'ي', $text);
        $text = str_replace(['ؤ', 'ئ'], 'ا', $text);

        // تقليص تكرار الحروف العربية فقط (بدون المساس بالأرقام أبداً!)
        $text = preg_replace('/([\p{Arabic}])\1{2,}/u', '$1', $text) ?? $text;
        $text = preg_replace('/([اويهه])\1+\b/u', '$1', $text) ?? $text;

        return trim(preg_replace('/\s+/u', ' ', $text) ?? $text);
    }

    /**
     * تحويل الأرقام المكتوبة بالحروف العامية والفصحى إلى أرقام (مثل: ميتين -> 200، عشر تلاف -> 10000)
     */
    public function normalizeWordNumbers(string $normalized): string
    {
        $replacements = [
            '/\bعشر تلاف\b/u' => '10000',
            '/\bعشره الاف\b/u' => '10000',
            '/\bخمس تلاف\b/u' => '5000',
            '/\bخمسه الاف\b/u' => '5000',
            '/\bتلت تلاف\b/u' => '3000',
            '/\bتلات تلاف\b/u' => '3000',
            '/\bاربع تلاف\b/u' => '4000',
            '/\bالفين ونص\b/u' => '2500',
            '/\bالفين\b/u' => '2000',
            '/\bالف ونص\b/u' => '1500',
            '/\bالف\b/u' => '1000',
            '/\bتسعميه\b/u' => '900',
            '/\bتمنميه\b/u' => '800',
            '/\bسبعميه\b/u' => '700',
            '/\bستميه\b/u' => '600',
            '/\bخمسميه\b/u' => '500',
            '/\bربعميه\b/u' => '400',
            '/\bتلتميه\b/u' => '300',
            '/\bتلتوميه\b/u' => '300',
            '/\bميتين\b/u' => '200',
            '/\bمايتين\b/u' => '200',
            '/\bميه وخمسين\b/u' => '150',
            '/\bميه\b/u' => '100',
            '/\bمايه\b/u' => '100',
            '/\bتسعين\b/u' => '90',
            '/\bتمانين\b/u' => '80',
            '/\bسبعين\b/u' => '70',
            '/\bستين\b/u' => '60',
            '/\bخمسين\b/u' => '50',
            '/\bاربعين\b/u' => '40',
            '/\bتلاتين\b/u' => '30',
            '/\bعشرين\b/u' => '20',
            '/\bعشره\b/u' => '10',
        ];

        return preg_replace(array_keys($replacements), array_values($replacements), $normalized) ?? $normalized;
    }

    /**
     * تقسيم الجمل المركبة (Multi-Intent Splitter): مثل "سجل 80 جنيه اوبر وقولي فاضلي كام"
     */
    public function splitCompoundQuery(string $raw): array
    {
        $raw = trim($raw);
        // لا تقسم لو كانت استشارة استراتيجية طويلة أو فيها روابط يوتيوب
        $norm = $this->normalizeArabic($raw);
        if (str_contains($norm, 'براند') || str_contains($norm, 'كاتجر') || str_contains($norm, 'تيكنيكال') || str_contains($norm, 'اعلانات') || preg_match('/https?:\/\//i', $raw)) {
            return [$raw];
        }

        $parts = preg_split('/\s+(?:وبعدين|وكمان|وقولي|وقوللي|واحسبلي|واحسب|وسجل|وسجّل|وبعد كده)\s+/u', $raw);
        if (!$parts || count($parts) < 2) {
            return [$raw];
        }

        // إعادة الفعل الضمني بعد وقولي / واحسب
        $clean = array_values(array_filter(array_map('trim', $parts), fn ($p) => mb_strlen($p, 'UTF-8') >= 4));
        return count($clean) >= 2 ? array_slice($clean, 0, 2) : [$raw];
    }

    /**
     * استخراج النطاق الزمني المرن (امبارح، أول امبارح، الأسبوع اللي فات، آخر X أيام)
     */
    public function extractDateRange(string $normalized): ?array
    {
        $today = \Carbon\Carbon::today();
        if (str_contains($normalized, 'اول امبارح') || str_contains($normalized, 'أول أمس')) {
            $d = $today->copy()->subDays(2)->toDateString();
            return ['start' => $d, 'end' => $d, 'label' => 'أول امبارح'];
        }
        if (str_contains($normalized, 'امبارح') || str_contains($normalized, 'امس')) {
            $d = $today->copy()->subDay()->toDateString();
            return ['start' => $d, 'end' => $d, 'label' => 'امبارح'];
        }
        if (str_contains($normalized, 'النهارده') && str_contains($normalized, 'صرفت كام')) {
            $d = $today->toDateString();
            return ['start' => $d, 'end' => $d, 'label' => 'النهاردة'];
        }
        if (str_contains($normalized, 'الاسبوع اللي فات') || str_contains($normalized, 'الاسبوع الماضي')) {
            return [
                'start' => $today->copy()->subDays(13)->toDateString(),
                'end' => $today->copy()->subDays(7)->toDateString(),
                'label' => 'الأسبوع اللي فات',
            ];
        }
        if (str_contains($normalized, 'الاسبوع ده') || str_contains($normalized, 'اخر اسبوع')) {
            return [
                'start' => $today->copy()->subDays(6)->toDateString(),
                'end' => $today->toDateString(),
                'label' => 'الأسبوع ده',
            ];
        }
        if (preg_match('/اخر\s*(\d+)\s*(يوم|ايام)/u', $normalized, $m)) {
            $days = max(1, min(90, (int) $m[1]));
            return [
                'start' => $today->copy()->subDays($days - 1)->toDateString(),
                'end' => $today->toDateString(),
                'label' => "آخر {$days} أيام",
            ];
        }
        if (str_contains($normalized, 'الشهر اللي فات') || str_contains($normalized, 'الشهر الماضي')) {
            $prev = $today->copy()->subMonthNoOverflow();
            return [
                'start' => $prev->copy()->startOfMonth()->toDateString(),
                'end' => $prev->copy()->endOfMonth()->toDateString(),
                'label' => 'الشهر اللي فات',
            ];
        }
        return null;
    }

    /**
     * استخراج الهدف + القيود المنفية + النتيجة التجارية (Goal-Constraint-Outcome Parser)
     */
    public function extractGoalConstraints(string $normalized): array
    {
        $negations = [];
        if (str_contains($normalized, 'تيكنيكال') || str_contains($normalized, 'مش عايز اتكلم') || str_contains($normalized, 'من غير كود') || str_contains($normalized, 'بدون كود') || str_contains($normalized, 'بسيط')) {
            $negations[] = 'non_technical';
        }

        $topic = 'general_content';
        if (str_contains($normalized, 'برمج') || str_contains($normalized, 'تقني') || str_contains($normalized, 'ذكاء') || str_contains($normalized, 'تكنولوج')) {
            $topic = 'tech_programming';
        } elseif (str_contains($normalized, 'مال') || str_contains($normalized, 'فلوس') || str_contains($normalized, 'بيزنس') || str_contains($normalized, 'تسويق')) {
            $topic = 'business_finance';
        }

        $wantsSponsorship = str_contains($normalized, 'براند') || str_contains($normalized, 'اعلانات') || str_contains($normalized, 'ديل') || str_contains($normalized, 'تمضي') || str_contains($normalized, 'رعاي') || str_contains($normalized, 'سبونسر');
        $wantsCategory = str_contains($normalized, 'كاتجر') || str_contains($normalized, 'تصنفني') || str_contains($normalized, 'تصنيف');
        $asksGap = str_contains($normalized, 'ناقص') || str_contains($normalized, 'ازاي') || str_contains($normalized, 'اعمل كده');

        return [
            'topic' => $topic,
            'negations' => $negations,
            'wants_sponsorship' => $wantsSponsorship,
            'wants_category' => $wantsCategory,
            'asks_gap' => $asksGap,
        ];
    }

    /**
     * تفكيك الجملة لكلمات مع الجذر الخفيف (Light Stem)
     */
    public function extractTokens(string $normalized): array
    {
        $cleaned = preg_replace('/[؟?!.,،:;()«»"\'\-]+/u', ' ', $normalized) ?? $normalized;
        $words = preg_split('/\s+/u', trim($cleaned)) ?: [];

        $stopWords = ['في', 'من', 'علي', 'الي', 'عن', 'ان', 'او', 'و', 'يا', 'دي', 'ده', 'دا', 'هل', 'هو', 'هي'];
        $tokens = [];

        foreach ($words as $w) {
            if ($w === '' || in_array($w, $stopWords, true)) {
                continue;
            }
            $tokens[] = $w;
            $stem = $this->lightStem($w);
            if ($stem !== $w && mb_strlen($stem, 'UTF-8') >= 3) {
                $tokens[] = $stem;
            }
        }

        return array_values(array_unique($tokens));
    }

    public function lightStem(string $word): string
    {
        $w = $word;
        $prefixes = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'];
        foreach ($prefixes as $pre) {
            if (str_starts_with($w, $pre) && mb_strlen($w, 'UTF-8') - mb_strlen($pre, 'UTF-8') >= 3) {
                $w = mb_substr($w, mb_strlen($pre, 'UTF-8'), null, 'UTF-8');
                break;
            }
        }

        $suffixes = ['ني', 'ها', 'هم', 'كم', 'نا', 'ات', 'ون', 'ين', 'ي', 'ك', 'ه'];
        foreach ($suffixes as $suf) {
            if (str_ends_with($w, $suf) && mb_strlen($w, 'UTF-8') - mb_strlen($suf, 'UTF-8') >= 3) {
                $w = mb_substr($w, 0, mb_strlen($w, 'UTF-8') - mb_strlen($suf, 'UTF-8'), 'UTF-8');
                break;
            }
        }

        return $w;
    }

    /**
     * حساب التشابه على مستوى الحروف UTF-8 (تجنب أخطاء البايت في levenshtein)
     */
    public function utf8Similarity(string $a, string $b): float
    {
        if ($a === $b) {
            return 1.0;
        }
        $charsA = preg_split('//u', $a, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $charsB = preg_split('//u', $b, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $lenA = count($charsA);
        $lenB = count($charsB);

        if ($lenA === 0 || $lenB === 0) {
            return 0.0;
        }

        $dp = range(0, $lenB);
        for ($i = 1; $i <= $lenA; $i++) {
            $prev = $dp[0];
            $dp[0] = $i;
            for ($j = 1; $j <= $lenB; $j++) {
                $temp = $dp[$j];
                if ($charsA[$i - 1] === $charsB[$j - 1]) {
                    $dp[$j] = $prev;
                } else {
                    $dp[$j] = 1 + min($prev, $dp[$j], $dp[$j - 1]);
                }
                $prev = $temp;
            }
        }

        $dist = $dp[$lenB];
        return 1.0 - ($dist / max($lenA, $lenB));
    }

    /**
     * التصنيف الموزون متعدد الإشارات + الذاكرة المكتسبة
     */
    public function classify(int $userId, string $raw, array $context = []): array
    {
        $normalized = $this->normalizeWordNumbers($this->normalizeArabic($raw));
        $tokens = $this->extractTokens($normalized);
        $hasNumber = preg_match('/\d+(?:\.\d{1,2})?/', $normalized) === 1;
        $hasYoutubeUrl = preg_match('/https?:\/\/(www\.)?(youtube\.com|youtu\.be)\/\S+/i', $raw) === 1;

        // 0. كشف أسئلة المتابعة القصيرة (Anaphora / Slot Carryover)
        if ($this->isFollowUpQuery($normalized, $context)) {
            $lastIntent = $context['last_intent'];
            return [
                'intent' => $lastIntent,
                'confidence' => 88,
                'is_follow_up' => true,
                'normalized' => $normalized,
                'tokens' => $tokens,
                'candidates' => [
                    ['intent' => $lastIntent, 'label' => self::INTENT_META[$lastIntent]['label'] ?? $lastIntent, 'score' => 88, 'confidence' => 88],
                ],
                'signals' => ["ربط بسياق الرسالة السابقة ({$lastIntent})"],
            ];
        }

        $scores = [];
        $signalsByIntent = [];
        foreach (array_keys(self::INTENT_META) as $intentKey) {
            $scores[$intentKey] = 0.0;
            $signalsByIntent[$intentKey] = [];
        }

        // 1. مطابقة القاموس الموزون + الجذور + التشابه الإملائي
        foreach (self::LEXICON as $intentKey => $phrases) {
            foreach ($phrases as $phrase => $weight) {
                if (str_contains($normalized, $phrase)) {
                    $scores[$intentKey] += $weight;
                    $signalsByIntent[$intentKey][] = "عبارة «{$phrase}»";
                    continue;
                }

                // فحص تشابه كل كلمة مفردة بالكلام المكتوب (للتسامح مع الأخطاء الإملائية مثل مصريف / اقصاط)
                if (!str_contains($phrase, ' ')) {
                    $phraseStem = $this->lightStem($phrase);
                    foreach ($tokens as $tok) {
                        if ($tok === $phrase || $tok === $phraseStem) {
                            $scores[$intentKey] += $weight * 0.9;
                            $signalsByIntent[$intentKey][] = "جذر «{$phrase}»";
                            break;
                        }
                        if (mb_strlen($tok, 'UTF-8') >= 4 && mb_strlen($phrase, 'UTF-8') >= 4) {
                            $sim = $this->utf8Similarity($tok, $phrase);
                            if ($sim >= 0.76) {
                                $scores[$intentKey] += $weight * $sim * 0.85;
                                $signalsByIntent[$intentKey][] = "تشابه إملائي «{$tok} ≈ {$phrase}»";
                                break;
                            }
                        }
                    }
                }
            }
        }

        // 2. الإشارات الهيكلية (الأرقام والروابط والأمر المباشر)
        if ($hasYoutubeUrl) {
            $scores['study_summarize'] += 85;
            $signalsByIntent['study_summarize'][] = 'وجود رابط يوتيوب';
        }
        if ($hasNumber) {
            if ($scores['expense_draft'] > 0) {
                $scores['expense_draft'] += 25;
                $signalsByIntent['expense_draft'][] = 'وجود مبلغ مالي';
            }
            if ($scores['what_if_spend'] > 0) {
                $scores['what_if_spend'] += 25;
                $signalsByIntent['what_if_spend'][] = 'وجود مبلغ للمحاكاة';
            }
            if ($scores['plan_create_draft'] > 0) {
                $scores['plan_create_draft'] += 15;
                $signalsByIntent['plan_create_draft'][] = 'وجود مدة أو رقم للخطة';
            }
        } else {
            // مصروف بلا رقم يقل وزنه لصالح تحليل الصرف أو الاستعلام
            $scores['expense_draft'] *= 0.45;
        }

        // إشارة مناقشة وتقييم أفكار (Brainstorming & Critique Mode)
        if (
            str_contains($normalized, 'رايك')
            || str_contains($normalized, 'كويس ولا')
            || str_contains($normalized, 'بدردش')
            || str_contains($normalized, 'اقتراح')
            || str_contains($normalized, 'فورمات')
            || $this->hasBackReference($normalized)
        ) {
            $scores['idea_critique'] += 65;
            $signalsByIntent['idea_critique'][] = 'طلب تقييم ومناقشة فكرة أو ربط مرجعي بسياق النقاش';
        }

        // حارس نقاء البحث: منع studio_research من التقاط جمل النفي أو النقاش العام دون أمر بحث صريح
        $explicitSearchVerb = preg_match('/(?:^|\s)(?:ابحث|دور|دورلي|ترند|ترندات|فيديوهات صاعده)(?:\s|$)/u', $normalized) === 1;
        if (!$explicitSearchVerb && ($this->isNegativeOrRedirectReply($normalized) || $this->hasBackReference($normalized) || $scores['idea_critique'] >= 55)) {
            $scores['studio_research'] *= 0.15;
        }

        // إشارة استراتيجية: قيود محتوى + شركات براندنج / تصنيف إعلاني
        $constraints = $this->extractGoalConstraints($normalized);
        if (($constraints['wants_sponsorship'] || $constraints['wants_category']) && !str_contains($normalized, 'رايك') && !str_contains($normalized, 'فورمات')) {
            $scores['strategic_brand_niche'] += 55;
            $signalsByIntent['strategic_brand_niche'][] = 'طلب استراتيجي يجمع بين التخصص والقيود أو الرعايات';
        } elseif (!empty($constraints['negations']) && !str_contains($normalized, 'رايك') && !str_contains($normalized, 'فورمات')) {
            $scores['strategic_brand_niche'] += 35;
        }

        // 3. قاعدة المعرفة المتعلّمة من المستخدمين (Active Learned Phrases)
        $learned = AssistantLearnedPhrase::where(function ($q) use ($userId) {
            $q->where('user_id', $userId)->orWhereNull('user_id');
        })->where('weight', '>', 0)->get();

        foreach ($learned as $lp) {
            if (!isset($scores[$lp->intent])) {
                continue;
            }
            $personalBoost = $lp->user_id === $userId ? 1.25 : 1.0;

            if ($lp->phrase_normalized === $normalized) {
                $scores[$lp->intent] += min(95, $lp->weight * 7 * $personalBoost);
                $signalsByIntent[$lp->intent][] = 'تعلم سابق مطابق تماماً';
                continue;
            }

            $lpTokens = $lp->tokens_json ?: $this->extractTokens($lp->phrase_normalized);
            if (!empty($lpTokens) && !empty($tokens)) {
                $common = count(array_intersect($tokens, $lpTokens));
                $union = count(array_unique(array_merge($tokens, $lpTokens)));
                $jaccard = $union > 0 ? ($common / $union) : 0;
                if ($jaccard >= 0.45) {
                    $scores[$lp->intent] += min(75, $lp->weight * 5 * $jaccard * $personalBoost);
                    $signalsByIntent[$lp->intent][] = 'تعلّم سابق متقارب (' . round($jaccard * 100) . '%)';
                }
            }
        }

        arsort($scores);
        $ranked = [];
        foreach ($scores as $k => $sc) {
            if ($sc <= 0) {
                continue;
            }
            $conf = min(99, (int) round(($sc / 65) * 100));
            $ranked[] = [
                'intent' => $k,
                'label' => self::INTENT_META[$k]['label'] ?? $k,
                'score' => round($sc, 1),
                'confidence' => $conf,
            ];
        }

        $top = $ranked[0] ?? null;
        $topConfidence = $top['confidence'] ?? 0;
        $topIntent = $top['intent'] ?? 'out_of_domain';

        // إذا كانت الثقة ضعيفة جداً: خارج النطاق / يحتاج توضيح
        if ($topConfidence < 30) {
            $topIntent = 'out_of_domain';
        } elseif ($topConfidence < 55 && count($ranked) >= 2 && ($ranked[0]['score'] - $ranked[1]['score']) < 12) {
            // نتيجتان متقاربتان بدون حسم واضح
            $topIntent = 'ambiguous';
        }

        return [
            'intent' => $topIntent,
            'raw_top_intent' => $top['intent'] ?? null,
            'confidence' => $topConfidence,
            'is_follow_up' => false,
            'normalized' => $normalized,
            'tokens' => $tokens,
            'candidates' => array_slice($ranked, 0, 3),
            'signals' => $top ? ($signalsByIntent[$top['intent']] ?? []) : [],
        ];
    }

    private function isFollowUpQuery(string $normalized, array $context): bool
    {
        if (empty($context['last_intent'])) {
            return false;
        }
        $words = preg_split('/\s+/u', $normalized) ?: [];
        if (count($words) > 5) {
            return false;
        }

        if (str_starts_with($normalized, 'طب ') || str_starts_with($normalized, 'و')) {
            return in_array($context['last_intent'], ['spending_analysis', 'studio_research', 'what_if_spend', 'idea_critique'], true);
        }

        if ($this->hasBackReference($normalized) && in_array($context['last_intent'], ['idea_critique', 'strategic_brand_niche'], true)) {
            return true;
        }

        return false;
    }

    /**
     * هل الرد يحمل موافقة حوارية صريحة على عرض المساعد الأخير؟
     */
    public function isAffirmativeReply(string $normalized): bool
    {
        $words = preg_split('/\s+/u', trim($normalized)) ?: [];
        if (count($words) > 7) {
            return false;
        }
        if ($this->isNegativeOrRedirectReply($normalized)) {
            return false;
        }
        return preg_match('/^(?:ايوه|اه|نعم|تمام|ماشي|موافق|يلا|اوكي|اوك|اكيد|طبعا|طلعهم|طلع|هات|ابدا|خلينا نطلع|نطلع سوا)/u', trim($normalized)) === 1
            || str_contains($normalized, 'طلع افكار')
            || str_contains($normalized, 'طلع ٣ افكار')
            || str_contains($normalized, 'طلع 3 افكار');
    }

    /**
     * هل الرد يحمل نفياً أو تصحيحاً أو إعادة توجيه للحوار؟
     */
    public function isNegativeOrRedirectReply(string $normalized): bool
    {
        $trimmed = trim($normalized);
        return preg_match('/^(?:لا|لأ|مفيش|مش|بلاش|سيبك|مش عايز|لا مفيش|لا مش|لأ مش|مش قصدي|غير قصدي)/u', $trimmed) === 1
            || str_contains($normalized, 'لا مفيش')
            || str_contains($normalized, 'مش عايز افكار')
            || str_contains($normalized, 'انا بتكلم علي')
            || str_contains($normalized, 'انا بتكلم على');
    }

    /**
     * هل تحتوي الجملة على ضمير أو إشارة مرجعية لكلام سابق في الشات؟
     */
    public function hasBackReference(string $normalized): bool
    {
        return preg_match('/(?:الي قلته|اللي قلته|اللي فوق|الي فوق|اللي فات|الي فات|بتكلم علي|بتكلم على|نرجع ل|الفورمات ده|الاقتراح ده|الموضوع ده|الكلام ده)/u', $normalized) === 1;
    }

    /**
     * استخراج رقم النقطة المشار إليها في رد المساعد (1-based، أو -1 لآخر نقطة)
     */
    public function extractPointIndex(string $normalized): ?int
    {
        if (str_contains($normalized, 'اخر نقطه') || str_contains($normalized, 'اخر حته')) {
            return -1;
        }
        $map = [
            'الاول' => 1, 'الاولي' => 1, 'اول نقطه' => 1, 'رقم 1' => 1, 'نقطه 1' => 1,
            'التاني' => 2, 'التانيه' => 2, 'تاني نقطه' => 2, 'رقم 2' => 2, 'نقطه 2' => 2,
            'التالت' => 3, 'التالته' => 3, 'تالت نقطه' => 3, 'رقم 3' => 3, 'نقطه 3' => 3,
            'الرابع' => 4, 'الرابعه' => 4, 'رابع نقطه' => 4, 'رقم 4' => 4, 'نقطه 4' => 4,
        ];
        foreach ($map as $needle => $idx) {
            if (str_contains($normalized, $needle)) {
                return $idx;
            }
        }
        return null;
    }

    /**
     * حارس نقاء الكلمات المفتاحية للبحث عن محتوى
     */
    public function isCleanResearchKeyword(string $keyword, string $normalized): bool
    {
        if ($this->isNegativeOrRedirectReply($normalized) || $this->hasBackReference($normalized)) {
            return false;
        }
        $kwNorm = $this->normalizeArabic($keyword);
        if (preg_match('/^(?:لا|لأ|مش|مفيش|بلاش)\b/u', $kwNorm) === 1) {
            return false;
        }
        if (str_contains($kwNorm, 'نطلع سوا') || str_contains($kwNorm, 'بنفس الاسلوب')) {
            return false;
        }
        $words = preg_split('/\s+/u', trim($kwNorm)) ?: [];
        return count($words) <= 6;
    }
}
