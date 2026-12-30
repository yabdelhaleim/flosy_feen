<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assistant_learned_phrases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('phrase_normalized', 255)->index();
            $table->json('tokens_json')->nullable();
            $table->string('intent', 64)->index();
            $table->integer('weight')->default(10);
            $table->unsignedInteger('hits_count')->default(1);
            $table->timestamps();
        });

        Schema::create('assistant_user_aliases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('alias_normalized', 120)->index();
            $table->string('category', 32);
            $table->unsignedInteger('hits_count')->default(1);
            $table->timestamps();

            $table->unique(['user_id', 'alias_normalized']);
        });

        Schema::create('assistant_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->enum('role', ['user', 'assistant']);
            $table->text('message');
            $table->string('intent', 64)->nullable();
            $table->json('thinking_steps')->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assistant_messages');
        Schema::dropIfExists('assistant_user_aliases');
        Schema::dropIfExists('assistant_learned_phrases');
    }
};
