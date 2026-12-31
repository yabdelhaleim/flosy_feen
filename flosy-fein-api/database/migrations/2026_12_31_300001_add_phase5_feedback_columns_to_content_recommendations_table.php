<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_recommendations', function (Blueprint $table) {
            $table->string('rejection_reason', 48)->nullable()->after('status');
            $table->timestamp('feedback_action_at')->nullable()->after('rejection_reason');
            $table->json('candidate_match_ids_json')->nullable()->after('linked_content_item_id');
            $table->decimal('match_confidence', 4, 3)->nullable()->after('match_method');
            $table->decimal('predicted_z_log', 6, 3)->nullable()->after('match_confidence');
            $table->decimal('actual_z_log_7d', 6, 3)->nullable()->after('predicted_z_log');
            $table->timestamp('outcome_evaluated_at')->nullable()->after('actual_z_log_7d');
        });
    }

    public function down(): void
    {
        Schema::table('content_recommendations', function (Blueprint $table) {
            $table->dropColumn([
                'rejection_reason',
                'feedback_action_at',
                'candidate_match_ids_json',
                'match_confidence',
                'predicted_z_log',
                'actual_z_log_7d',
                'outcome_evaluated_at',
            ]);
        });
    }
};
