<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('content_metric_snapshots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('content_item_id')->constrained('content_items')->cascadeOnDelete();
            $table->string('snapshot_type', 16);
            $table->string('milestone_label', 16)->nullable();
            $table->unsignedInteger('target_offset_sec')->nullable();
            $table->string('idempotency_key', 64);
            $table->string('source_mode', 32);
            $table->string('metric_schema_version', 16)->default('v1');
            $table->unsignedBigInteger('seconds_since_publish')->nullable();
            $table->unsignedBigInteger('views')->nullable();
            $table->unsignedBigInteger('unique_reach')->nullable();
            $table->unsignedBigInteger('impressions')->nullable();
            $table->unsignedBigInteger('likes')->nullable();
            $table->unsignedBigInteger('comments')->nullable();
            $table->unsignedBigInteger('shares')->nullable();
            $table->unsignedBigInteger('saves')->nullable();
            $table->decimal('ctr', 6, 3)->nullable();
            $table->decimal('avg_watch_sec', 8, 2)->nullable();
            $table->json('platform_extras_json')->nullable();
            $table->timestamp('captured_at');
            $table->timestamps();

            $table->unique(['content_item_id', 'idempotency_key'], 'cms_item_idempotency_unique');
            $table->index(['content_item_id', 'captured_at'], 'cms_item_captured_idx');
            $table->index(['snapshot_type', 'milestone_label'], 'cms_type_milestone_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('content_metric_snapshots');
    }
};
