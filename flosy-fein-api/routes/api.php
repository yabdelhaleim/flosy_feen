<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\InstallmentController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\SummaryController;
use App\Http\Controllers\Api\GoalController;
use App\Http\Controllers\Api\ContentStudioController;
use App\Http\Controllers\Api\GrowthCopilotController;
use App\Http\Controllers\Api\AssistantController;

// ===== Public Routes (بدون تسجيل دخول) =====
Route::prefix('auth')->group(function () {
    Route::post('register', [AuthController::class, 'register']);
    Route::post('login',    [AuthController::class, 'login']);
    Route::get('google',          [AuthController::class, 'googleRedirect']);
    Route::get('google/callback', [AuthController::class, 'googleCallback']);
});

// ===== Protected Routes (يتطلب Bearer Token عبر Sanctum) =====
Route::middleware('auth:sanctum')->group(function () {

    // Auth
    Route::post('auth/logout', [AuthController::class, 'logout']);

    // Profile & Salary & Account Data
    Route::get('profile', [ProfileController::class, 'show']);
    Route::put('profile', [ProfileController::class, 'update']);
    Route::get('account/export', [ProfileController::class, 'exportData']);
    Route::delete('account', [ProfileController::class, 'destroyAccount']);

    // Expenses CRUD
    Route::apiResource('expenses', ExpenseController::class);

    // Installments CRUD & Payments
    Route::apiResource('installments', InstallmentController::class);
    Route::patch(
        'installments/{installment}/payments/{payment}/pay',
        [InstallmentController::class, 'markAsPaid']
    );

    // Dashboard & Unified Summary
    Route::get('dashboard', [DashboardController::class, 'index']);
    Route::get('summary', [SummaryController::class, 'index']);

    // Goals & Smart Tracker
    Route::get('goals/review/weekly', [GoalController::class, 'weeklyReview']);
    Route::post('goals/rewards', [GoalController::class, 'storeReward']);
    Route::patch('goals/rewards/{id}/claim', [GoalController::class, 'claimReward']);
    Route::get('goals', [GoalController::class, 'index']);
    Route::post('goals', [GoalController::class, 'store']);
    Route::get('goals/{id}', [GoalController::class, 'show']);
    Route::delete('goals/{id}', [GoalController::class, 'destroy']);
    Route::post('goals/{id}/rebalance', [GoalController::class, 'rebalance']);
    Route::post('goals/{id}/savings', [GoalController::class, 'addSavings']);
    Route::patch('goal-tasks/{taskId}/complete', [GoalController::class, 'completeTask']);
    Route::patch('goal-tasks/{taskId}/postpone', [GoalController::class, 'postponeTask']);
    Route::post('goal-tasks/{taskId}/split', [GoalController::class, 'splitTask']);

    // Content Studio (Zero-AI Research, YouTube & Trends)
    Route::prefix('studio')->middleware('throttle:30,1')->group(function () {
        Route::post('research', [ContentStudioController::class, 'research']);
        Route::post('channel', [ContentStudioController::class, 'analyzeChannel']);
        Route::post('score-title', [ContentStudioController::class, 'scoreTitle']);
        Route::post('to-goal', [ContentStudioController::class, 'convertToGoal']);
    });

    // Unified Growth Co-Pilot & Study Summarizer
    Route::prefix('copilot')->middleware('throttle:30,1')->group(function () {
        Route::get('/', [GrowthCopilotController::class, 'index']);
        Route::post('/', [GrowthCopilotController::class, 'store']);
        Route::get('/{id}', [GrowthCopilotController::class, 'show'])->whereNumber('id');
        Route::post('/{id}/sync', [GrowthCopilotController::class, 'sync'])->whereNumber('id');
        Route::post('/{id}/action-to-goal', [GrowthCopilotController::class, 'actionToGoal'])->whereNumber('id');
        Route::delete('/{id}', [GrowthCopilotController::class, 'destroy'])->whereNumber('id');
        Route::post('/study/summarize', [GrowthCopilotController::class, 'summarizeStudyVideo']);
        Route::post('/study/spaced-repetition', [GrowthCopilotController::class, 'scheduleSpacedRepetition']);
    });

    // Smart Personal Assistant (Account-Aware + Self-Learning + Conversational Plan Builder)
    Route::prefix('assistant')->middleware('throttle:40,1')->group(function () {
        Route::get('/history', [AssistantController::class, 'history']);
        Route::delete('/history', [AssistantController::class, 'clearHistory']);
        Route::post('/chat', [AssistantController::class, 'chat']);
        Route::post('/learn', [AssistantController::class, 'learn']);
        Route::post('/execute', [AssistantController::class, 'execute']);
    });
});