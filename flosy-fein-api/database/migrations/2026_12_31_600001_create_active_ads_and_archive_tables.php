<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('active_ad_opportunities', function (Blueprint $table) {
            $table->id();
            $table->string('brand_name', 120);
            $table->string('vertical_slug', 64);
            $table->string('campaign_title', 200);
            $table->string('platform', 24)->default('youtube');
            $table->unsignedBigInteger('min_p25_views')->default(1000);
            $table->string('required_tier', 24)->default('nano');
            $table->string('payout_model', 32)->default('cpa_fixed');
            $table->string('payout_display', 120);
            $table->string('destination_url', 500)->nullable();
            $table->string('source_provider', 64)->default('first_party_brief');
            $table->timestamp('expires_at');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['is_active', 'expires_at', 'vertical_slug'], 'aao_active_exp_vert_idx');
        });

        Schema::create('content_metric_snapshots_archive', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('original_snapshot_id')->unique();
            $table->unsignedBigInteger('content_item_id')->index();
            $table->string('snapshot_type', 16)->default('periodic');
            $table->string('source_mode', 32);
            $table->string('metric_schema_version', 16)->default('v1');
            $table->string('idempotency_key', 64);
            $table->unsignedBigInteger('seconds_since_publish')->nullable();
            $table->timestamp('captured_at');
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
            $table->timestamp('archived_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('content_metric_snapshots_archive');
        Schema::dropIfExists('active_ad_opportunities');
    }
};
