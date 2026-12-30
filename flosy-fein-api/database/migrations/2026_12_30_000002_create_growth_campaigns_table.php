<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('growth_campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->string('title');
            $table->string('domain')->default('content'); // content, coding, business, study, finance
            $table->string('objective')->default('subscribers'); // subscribers, views, engagement, commits, revenue, lessons, savings
            $table->string('source_identifier')->nullable(); // @handle / UC... / github username
            $table->json('competitor_sources')->nullable();
            $table->decimal('baseline_value', 14, 2)->default(0);
            $table->decimal('current_value', 14, 2)->default(0);
            $table->decimal('target_gain', 14, 2)->default(1000);
            $table->integer('duration_days')->default(30);
            $table->date('start_date');
            $table->date('end_date');
            $table->string('status')->default('active'); // active, completed, paused
            $table->timestamp('last_synced_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('growth_campaigns');
    }
};
