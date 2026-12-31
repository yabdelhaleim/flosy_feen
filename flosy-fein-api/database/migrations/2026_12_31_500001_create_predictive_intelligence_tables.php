<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('creator_intelligence_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('platform', 24);
            $table->string('format', 24);
            $table->unsignedBigInteger('baseline_median_views')->default(0);
            $table->decimal('baseline_mad_log', 8, 4)->default(0);
            $table->json('calibrated_weights_json')->nullable();
            $table->json('evidence_counts_json')->nullable();
            $table->timestamp('last_calibrated_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'platform', 'format'], 'cip_user_plat_fmt_uq');
        });

        Schema::create('prediction_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('predictor_type', 32); // best_time | topic | format | outcome | funnel
            $table->string('status', 32); // insufficient_evidence | active
            $table->unsignedInteger('sample_size')->default(0);
            $table->unsignedInteger('required_sample')->default(0);
            $table->decimal('mae_score', 6, 3)->nullable();
            $table->decimal('baseline_mae', 6, 3)->nullable();
            $table->json('prediction_payload_json')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'predictor_type', 'created_at'], 'pal_user_type_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('prediction_audit_logs');
        Schema::dropIfExists('creator_intelligence_profiles');
    }
};
