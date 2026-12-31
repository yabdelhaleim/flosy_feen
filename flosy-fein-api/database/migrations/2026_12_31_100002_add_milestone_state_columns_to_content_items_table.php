<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('content_items', function (Blueprint $table) {
            $table->json('milestone_states_json')->nullable()->after('latest_metric_provenance_json');
            $table->boolean('is_live_stream')->default(false)->after('format');

            $table->index(['ownership_scope', 'format', 'published_at'], 'ci_scope_fmt_pub_idx');
        });
    }

    public function down(): void
    {
        Schema::table('content_items', function (Blueprint $table) {
            $table->dropIndex('ci_scope_fmt_pub_idx');
            $table->dropColumn([
                'milestone_states_json',
                'is_live_stream',
            ]);
        });
    }
};
