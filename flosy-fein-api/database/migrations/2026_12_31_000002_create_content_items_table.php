<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('content_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('platform_connection_id')
                ->nullable()
                ->constrained('platform_connections')
                ->nullOnDelete();
            $table->string('platform', 24);
            $table->string('ownership_scope', 24)->default('owned');
            $table->string('discovery_source', 32)->default('youtube_data_v3');
            $table->string('external_account_id', 128)->nullable();
            $table->string('format', 24)->default('unknown');
            $table->string('external_id', 128);
            $table->string('url', 512);
            $table->text('title_or_caption');
            $table->unsignedInteger('duration_sec')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->json('tokens_json')->nullable();
            $table->string('angle_tag', 40)->nullable();
            $table->unsignedBigInteger('latest_views')->nullable();
            $table->unsignedBigInteger('latest_likes')->nullable();
            $table->unsignedBigInteger('latest_comments')->nullable();
            $table->timestamp('latest_synced_at')->nullable();
            $table->json('latest_metric_provenance_json')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'platform', 'external_id'], 'ci_user_platform_external_unique');
            $table->index(['platform_connection_id', 'external_id'], 'ci_conn_external_idx');
            $table->index(['user_id', 'platform', 'format', 'published_at'], 'ci_user_plat_fmt_pub_idx');
            $table->index(['platform', 'published_at'], 'ci_plat_pub_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('content_items');
    }
};
