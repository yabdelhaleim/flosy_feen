<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PlatformConnection extends Model
{
    use HasFactory;

    public const PLATFORMS = ['youtube', 'instagram', 'facebook', 'tiktok'];
    public const AUTH_MODES = ['public_handle', 'oauth'];
    public const STATUSES = ['active', 'paused', 'disconnected', 'revoked'];

    protected $fillable = [
        'user_id',
        'platform',
        'external_account_id',
        'account_handle',
        'account_name',
        'account_type',
        'timezone',
        'auth_mode',
        'access_token',
        'refresh_token',
        'scopes_json',
        'token_expires_at',
        'last_synced_at',
        'catalog_backfilled_at',
        'catalog_coverage',
        'catalog_next_page_token',
        'last_sync_error',
        'last_quota_blocked_until',
        'status',
    ];

    protected $hidden = [
        'access_token',
        'refresh_token',
    ];

    protected $appends = [
        'has_oauth_tokens',
    ];

    protected $casts = [
        'access_token'             => 'encrypted',
        'refresh_token'            => 'encrypted',
        'scopes_json'              => 'array',
        'token_expires_at'         => 'datetime',
        'last_synced_at'           => 'datetime',
        'catalog_backfilled_at'    => 'datetime',
        'last_quota_blocked_until' => 'datetime',
    ];

    public function getHasOauthTokensAttribute(): bool
    {
        return !empty($this->attributes['access_token']);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function contentItems()
    {
        return $this->hasMany(ContentItem::class, 'platform_connection_id');
    }

    public function recommendations()
    {
        return $this->hasMany(ContentRecommendation::class, 'platform_connection_id');
    }
}
