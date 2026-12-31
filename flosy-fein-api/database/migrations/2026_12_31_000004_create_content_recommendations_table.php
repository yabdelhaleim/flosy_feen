<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('content_recommendations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('platform_connection_id')
                ->nullable()
                ->constrained('platform_connections')
                ->nullOnDelete();
            $table->string('platform', 24);
            $table->string('target_format', 24);
            $table->string('topic_label', 255);
            $table->json('tokens_json')->nullable();
            $table->string('angle_tag', 40)->nullable();
            $table->string('hook_pattern', 64)->nullable();
            $table->json('title_candidates_json')->nullable();
            $table->decimal('opportunity_score', 5, 2)->nullable();
            $table->unsignedTinyInteger('confidence_score')->nullable();
            $table->json('reasons_json')->nullable();
            $table->string('status', 24)->default('suggested');
            $table->foreignId('goal_id')
                ->nullable()
                ->constrained('goals')
                ->nullOnDelete();
            $table->foreignId('linked_content_item_id')
                ->nullable()
                ->constrained('content_items')
                ->nullOnDelete();
            $table->string('match_method', 24)->nullable();
            $table->timestamps();

            $table->index(['user_id', 'platform', 'status', 'created_at'], 'cr_user_plat_status_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('content_recommendations');
    }
};
