<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('goal_tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('goal_id')->constrained('goals')->onDelete('cascade');
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->string('title');
            $table->integer('duration_minutes')->default(30);
            $table->date('scheduled_date');
            $table->string('status')->default('pending');
            $table->integer('postpone_count')->default(0);
            $table->timestamp('completed_at')->nullable();
            $table->integer('xp_earned')->default(10);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('goal_tasks');
    }
};