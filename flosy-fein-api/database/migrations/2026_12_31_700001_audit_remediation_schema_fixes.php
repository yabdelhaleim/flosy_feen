<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('users', 'is_admin')) {
            Schema::table('users', function (Blueprint $table) {
                $table->boolean('is_admin')->default(false)->after('youtube_api_key');
            });
        }

        Schema::table('content_metric_snapshots', function (Blueprint $table) {
            $table->string('metric_schema_version', 32)->default('v1')->change();
        });

        Schema::table('content_metric_snapshots_archive', function (Blueprint $table) {
            $table->string('metric_schema_version', 32)->default('v1')->change();
        });
    }

    public function down(): void
    {
        Schema::table('content_metric_snapshots_archive', function (Blueprint $table) {
            $table->string('metric_schema_version', 16)->default('v1')->change();
        });

        Schema::table('content_metric_snapshots', function (Blueprint $table) {
            $table->string('metric_schema_version', 16)->default('v1')->change();
        });

        if (Schema::hasColumn('users', 'is_admin')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('is_admin');
            });
        }
    }
};
