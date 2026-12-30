<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('growth_snapshots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->constrained('growth_campaigns')->onDelete('cascade');
            $table->date('snapshot_date');
            $table->decimal('metric_value', 14, 2)->default(0);
            $table->decimal('daily_delta', 14, 2)->default(0);
            $table->json('secondary_metrics')->nullable();
            $table->text('coach_note')->nullable();
            $table->timestamps();

            $table->unique(['campaign_id', 'snapshot_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('growth_snapshots');
    }
};
