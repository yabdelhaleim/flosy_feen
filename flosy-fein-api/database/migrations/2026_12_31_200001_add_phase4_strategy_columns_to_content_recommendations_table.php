<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_recommendations', function (Blueprint $table) {
            $table->string('edited_title', 255)->nullable()->after('topic_label');
            $table->string('duration_bucket', 32)->nullable()->after('target_format');
            $table->json('script_outline_json')->nullable()->after('title_candidates_json');
            $table->string('strategy_version', 24)->default('v2')->after('script_outline_json');
        });
    }

    public function down(): void
    {
        Schema::table('content_recommendations', function (Blueprint $table) {
            $table->dropColumn([
                'edited_title',
                'duration_bucket',
                'script_outline_json',
                'strategy_version',
            ]);
        });
    }
};
