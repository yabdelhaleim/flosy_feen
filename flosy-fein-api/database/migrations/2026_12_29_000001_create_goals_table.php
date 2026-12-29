<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('goals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->string('title');
            $table->string('domain')->default('general');
            $table->decimal('total_hours', 8, 2)->default(10);
            $table->integer('daily_minutes')->default(30);
            $table->date('start_date');
            $table->date('deadline');
            $table->decimal('target_amount', 12, 2)->nullable();
            $table->decimal('saved_amount', 12, 2)->default(0);
            $table->string('status')->default('active');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('goals');
    }
};