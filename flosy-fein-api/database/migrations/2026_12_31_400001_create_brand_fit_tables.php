<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('brand_vertical_taxonomies', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 64)->unique();
            $table->string('name_ar', 120);
            $table->string('name_en', 120);
            $table->json('keywords_json');
            $table->json('preferred_formats_json')->nullable();
            $table->unsignedBigInteger('min_p25_views')->default(1000);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('creator_brand_fit_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('vertical_slug', 64);
            $table->string('platform', 24)->default('all');
            $table->decimal('fit_score', 5, 2);
            $table->unsignedBigInteger('p25_stable_views')->default(0);
            $table->string('commercial_tier', 24); // nano | micro | mid | macro
            $table->unsignedTinyInteger('confidence_score');
            $table->boolean('has_oauth_demographics')->default(false);
            $table->boolean('is_active_paid_offer')->default(false);
            $table->json('reasons_json')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'fit_score'], 'cbfr_user_fit_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('creator_brand_fit_reports');
        Schema::dropIfExists('brand_vertical_taxonomies');
    }
};
