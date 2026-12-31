<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_connections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('platform', 24);
            $table->string('external_account_id', 128);
            $table->string('account_handle', 128)->nullable();
            $table->string('account_name', 255)->nullable();
            $table->string('account_type', 32)->default('channel');
            $table->string('timezone', 64)->nullable();
            $table->string('auth_mode', 24)->default('public_handle');
            $table->text('access_token')->nullable();
            $table->text('refresh_token')->nullable();
            $table->json('scopes_json')->nullable();
            $table->timestamp('token_expires_at')->nullable();
            $table->timestamp('last_synced_at')->nullable();
            $table->text('last_sync_error')->nullable();
            $table->string('status', 24)->default('active');
            $table->timestamps();

            $table->unique(['user_id', 'platform', 'external_account_id'], 'pc_user_platform_account_unique');
            $table->index(['platform', 'status'], 'pc_platform_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_connections');
    }
};
