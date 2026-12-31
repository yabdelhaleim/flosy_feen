<?php

namespace App\Jobs;

use App\Services\Intelligence\PublicOutcomeEvaluatorService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class EvaluatePublicOutcomeJob implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 1;
    public int $timeout = 60;
    public int $uniqueFor = 900;

    public function __construct(public readonly ?int $expectedUserId = null)
    {
    }

    public function uniqueId(): string
    {
        return 'eval_public_outcomes:' . ($this->expectedUserId ?? 'all');
    }

    public function handle(PublicOutcomeEvaluatorService $evaluator): void
    {
        if (!config('intelligence.public_feedback_enabled')) {
            return;
        }

        $evaluator->evaluatePendingOutcomes($this->expectedUserId);
    }
}
