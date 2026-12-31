<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('platform_connections', function (Blueprint $table) {
            $table->timestamp('catalog_backfilled_at')->nullable()->after('last_synced_at');
            $table->string('catalog_coverage', 24)->default('none')->after('catalog_backfilled_at');
            $table->string('catalog_next_page_token', 255)->nullable()->after('catalog_coverage');
            $table->timestamp('last_quota_blocked_until')->nullable()->after('last_sync_error');
        });
    }

    public function down(): void
    {
        Schema::table('platform_connections', function (Blueprint $table) {
            $table->dropColumn([
                'catalog_backfilled_at',
                'catalog_coverage',
                'catalog_next_page_token',
                'last_quota_blocked_until',
            ]);
        });
    }
};
