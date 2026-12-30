<?php

namespace App\Services;

use App\Models\Goal;
use App\Models\GoalTask;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class StudySummarizerService
{
    public function __construct(protected ContentStudioService $studioService)
    {
    }

    /**
     * تلخيص فيديو يوتيوب أو نص مذاكرة باستخدام خوارزمية استخراجية (Zero AI Cost)
     */
    public function summarize(?User $user, ?string $videoUrl, ?string $rawNotes = null): array
    {
        $videoId = $videoUrl ? $this->extractSafeVideoId($videoUrl) : null;
        if ($videoUrl && !$videoId) {
            throw new \InvalidArgumentException('من فضلك أدخل رابط فيديو يوتيوب صحيح');
        }

        $title = 'ملخص المذاكرة';
        $channel = '';
        $chapters = [];
        $transcriptText = '';
        $sourceMode = 'pasted_notes';

        if ($videoId) {
            $meta = $this->fetchVideoDetails($user, $videoId);
            $title = $meta['title'] ?: "فيديو تعليمي ({$videoId})";
            $channel = $meta['channel'] ?? '';
            $chapters = $this->extractChapters($meta['description'] ?? '');
            $transcriptText = $this->fetchPublicCaptions($videoId);

            if (!empty($transcriptText)) {
                $sourceMode = 'youtube_captions';
            } elseif (!empty($chapters)) {
                $sourceMode = 'youtube_chapters';
                $transcriptText = implode('. ', array_map(fn ($c) => "{$c['time']} {$c['title']}", $chapters));
            } elseif (!empty($meta['description'])) {
                $sourceMode = 'youtube_description';
                $transcriptText = $meta['description'];
            }
        }

        if (!empty($rawNotes)) {
            $transcriptText = trim($rawNotes . "\n" . $transcriptText);
            if (!$videoId) {
                $sourceMode = 'pasted_notes';
            }
        }

        $keyPoints = $this->extractiveSummarize($transcriptText, 6);
        $flashcards = $this->buildFlashcards($title, $chapters, $keyPoints);

        return [
            'video_id' => $videoId,
            'title' => $title,
            'channel' => $channel,
            'source_mode' => $sourceMode,
            'has_captions' => $sourceMode === 'youtube_captions',
            'chapters' => $chapters,
            'key_points' => $keyPoints,
            'flashcards' => $flashcards,
            'spaced_repetition_plan' => [
                ['day' => 3, 'label' => 'المراجعة الأولى (بعد 3 أيام) — 5 دقايق'],
                ['day' => 7, 'label' => 'المراجعة الثانية (بعد أسبوع) — 5 دقايق'],
                ['day' => 21, 'label' => 'المراجعة الثالثة (بعد 21 يوم) — تثبيت نهائي'],
            ],
        ];
    }

    /**
     * جدولة مهام التكرار المتباعد (3، 7، 21 يوم) تلقائياً في أهدافي
     */
    public function scheduleSpacedRepetition(User $user, string $lessonTitle): Goal
    {
        return DB::transaction(function () use ($user, $lessonTitle) {
            $cleanTitle = mb_substr(trim($lessonTitle), 0, 160);

            $goal = Goal::create([
                'user_id' => $user->id,
                'title' => "مراجعة متباعدة: {$cleanTitle}",
                'domain' => 'study',
                'total_hours' => 0.5,
                'daily_minutes' => 10,
                'start_date' => Carbon::today()->toDateString(),
                'deadline' => Carbon::today()->addDays(21)->toDateString(),
                'status' => 'active',
            ]);

            $intervals = [
                ['days' => 3, 'label' => 'مراجعة أولى (اليوم 3): استرجاع سريع للنقاط الأساسية'],
                ['days' => 7, 'label' => 'مراجعة ثانية (اليوم 7): حل سؤال أو تطبيق عملي'],
                ['days' => 21, 'label' => 'مراجعة نهائية (اليوم 21): تثبيت المعلومة في الذاكرة طويلة المدى'],
            ];

            foreach ($intervals as $step) {
                GoalTask::create([
                    'goal_id' => $goal->id,
                    'user_id' => $user->id,
                    'title' => "{$step['label']} — {$cleanTitle}",
                    'duration_minutes' => 10,
                    'scheduled_date' => Carbon::today()->addDays($step['days'])->toDateString(),
                    'status' => 'pending',
                    'xp_earned' => 20,
                ]);
            }

            return $goal->load('tasks');
        });
    }

    private function extractSafeVideoId(string $input): ?string
    {
        $input = trim($input);
        if (preg_match('/^[a-zA-Z0-9_-]{11}$/', $input)) {
            return $input;
        }
        if (!filter_var($input, FILTER_VALIDATE_URL)) {
            return null;
        }
        $parts = parse_url($input);
        $host = strtolower($parts['host'] ?? '');
        if (!in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'])) {
            return null;
        }
        if ($host === 'youtu.be') {
            $seg = ltrim($parts['path'] ?? '', '/');
            return preg_match('/^[a-zA-Z0-9_-]{11}/', $seg, $m) ? $m[0] : null;
        }
        parse_str($parts['query'] ?? '', $qs);
        if (!empty($qs['v']) && preg_match('/^[a-zA-Z0-9_-]{11}$/', $qs['v'])) {
            return $qs['v'];
        }
        if (preg_match('#^/(shorts|embed)/([a-zA-Z0-9_-]{11})#', $parts['path'] ?? '', $m)) {
            return $m[2];
        }
        return null;
    }

    private function fetchVideoDetails(?User $user, string $videoId): array
    {
        $apiInfo = $this->studioService->resolveApiKey($user);
        $cacheKey = 'yt_video_meta_' . $videoId . '_' . ($apiInfo['key'] ? 'v3' : 'oembed');

        return Cache::remember($cacheKey, 1800, function () use ($apiInfo, $videoId) {
            if ($apiInfo['key']) {
                try {
                    $res = Http::timeout(8)->get('https://www.googleapis.com/youtube/v3/videos', [
                        'part' => 'snippet',
                        'id' => $videoId,
                        'key' => $apiInfo['key'],
                    ]);
                    $item = $res->json('items.0.snippet');
                    if ($item) {
                        return [
                            'title' => $item['title'] ?? '',
                            'channel' => $item['channelTitle'] ?? '',
                            'description' => $item['description'] ?? '',
                        ];
                    }
                } catch (\Throwable) {
                }
            }

            try {
                $oembed = Http::timeout(6)->get('https://www.youtube.com/oembed', [
                    'url' => "https://www.youtube.com/watch?v={$videoId}",
                    'format' => 'json',
                ]);
                if ($oembed->successful()) {
                    return [
                        'title' => $oembed->json('title') ?? '',
                        'channel' => $oembed->json('author_name') ?? '',
                        'description' => '',
                    ];
                }
            } catch (\Throwable) {
            }

            return ['title' => '', 'channel' => '', 'description' => ''];
        });
    }

    private function extractChapters(string $description): array
    {
        if (empty($description)) {
            return [];
        }
        $chapters = [];
        $lines = preg_split('/\r\n|\r|\n/', $description) ?: [];
        foreach ($lines as $line) {
            if (preg_match('/(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–|:]?\s*(.+)/u', trim($line), $m)) {
                $title = trim($m[2]);
                if (mb_strlen($title) >= 2) {
                    $chapters[] = ['time' => $m[1], 'title' => $title];
                }
            }
        }
        return array_slice($chapters, 0, 15);
    }

    private function fetchPublicCaptions(string $videoId): string
    {
        $cacheKey = 'yt_captions_' . $videoId;
        return Cache::remember($cacheKey, 1800, function () use ($videoId) {
            try {
                $page = Http::timeout(7)
                    ->withHeaders(['User-Agent' => 'Mozilla/5.0'])
                    ->get("https://www.youtube.com/watch?v={$videoId}");

                if (!$page->successful()) {
                    return '';
                }

                if (preg_match('/"captionTracks":(\[.*?\])/', $page->body(), $m)) {
                    $tracks = json_decode($m[1], true);
                    if (is_array($tracks) && !empty($tracks[0]['baseUrl'])) {
                        $trackUrl = $tracks[0]['baseUrl'];
                        foreach ($tracks as $t) {
                            if (str_starts_with($t['languageCode'] ?? '', 'ar')) {
                                $trackUrl = $t['baseUrl'];
                                break;
                            }
                        }
                        if (str_starts_with($trackUrl, 'https://www.youtube.com/api/timedtext')) {
                            $xmlRes = Http::timeout(6)->get($trackUrl);
                            if ($xmlRes->successful()) {
                                $xml = @simplexml_load_string($xmlRes->body());
                                if ($xml && isset($xml->text)) {
                                    $parts = [];
                                    foreach ($xml->text as $node) {
                                        $parts[] = html_entity_decode((string) $node, ENT_QUOTES | ENT_HTML5, 'UTF-8');
                                    }
                                    return implode(' ', $parts);
                                }
                            }
                        }
                    }
                }
            } catch (\Throwable) {
            }
            return '';
        });
    }

    /**
     * خوارزمية التلخيص الاستخراجي (TF + Cue-Phrase Scoring) بدون AI
     */
    private function extractiveSummarize(string $text, int $limit = 6): array
    {
        $text = trim(preg_replace('/\s+/u', ' ', $text) ?? '');
        if (mb_strlen($text) < 20) {
            return ['لم يتوفر تفريغ نصي لهذا الفيديو — يمكنك لصق ملاحظاتك السريعة ليتم تلخيصها وجدولتها للمراجعة!'];
        }

        $sentences = preg_split('/(?<=[\.\!\؟\?\n])\s+/u', $text) ?: [];
        if (count($sentences) < 3) {
            // تقسيم التفريغ الطويل بدون علامات ترقيم إلى فقرات من 18 كلمة
            $words = preg_split('/\s+/u', $text) ?: [];
            $sentences = array_map(fn ($chunk) => implode(' ', $chunk), array_chunk($words, 18));
        }

        $stopwords = ['في', 'من', 'على', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'أن', 'إن', 'ما', 'لا', 'و', 'أو', 'the', 'and', 'is', 'to', 'of', 'in', 'that', 'you'];
        $freq = [];
        foreach (preg_split('/\s+/u', mb_strtolower($text)) ?: [] as $w) {
            $w = trim($w, ".,!?؟\"'()[]");
            if (mb_strlen($w) >= 3 && !in_array($w, $stopwords)) {
                $freq[$w] = ($freq[$w] ?? 0) + 1;
            }
        }

        $scored = [];
        foreach ($sentences as $idx => $s) {
            $s = trim($s);
            if (mb_strlen($s) < 18) {
                continue;
            }
            $score = 0;
            foreach (preg_split('/\s+/u', mb_strtolower($s)) ?: [] as $w) {
                $w = trim($w, ".,!?؟\"'()[]");
                $score += $freq[$w] ?? 0;
            }
            if (preg_match('/(أهم|الخلاصة|نقطة|قاعدة|خطوة|لازم|خد بالك|important|summary|key|rule|remember|first|finally)/iu', $s)) {
                $score += 25;
            }
            $scored[] = ['idx' => $idx, 'text' => $s, 'score' => $score];
        }

        usort($scored, fn ($a, $b) => $b['score'] <=> $a['score']);
        $top = array_slice($scored, 0, $limit);
        usort($top, fn ($a, $b) => $a['idx'] <=> $b['idx']);

        return array_values(array_map(fn ($item) => $item['text'], $top));
    }

    private function buildFlashcards(string $title, array $chapters, array $keyPoints): array
    {
        $cards = [];
        if (!empty($chapters)) {
            foreach (array_slice($chapters, 0, 3) as $ch) {
                $cards[] = [
                    'q' => "ما المحور الأساسي في جزء «{$ch['title']}» ({$ch['time']})؟",
                    'a' => $keyPoints[0] ?? "راجع الدقيقة {$ch['time']} من «{$title}».",
                ];
            }
        } else {
            foreach (array_slice($keyPoints, 0, 3) as $idx => $pt) {
                $cards[] = [
                    'q' => "نقطة تركيز #" . ($idx + 1) . " في «{$title}»",
                    'a' => $pt,
                ];
            }
        }
        return $cards;
    }
}
