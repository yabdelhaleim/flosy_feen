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
        $normalized = $this->normalizeArabic($raw);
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
            return in_array($context['last_intent'], ['spending_analysis', 'studio_research', 'what_if_spend'], true);
        }

        return false;
    }
}
