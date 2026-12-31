<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Intelligence Sync & Quota Guardrails (Phase 2)
    |--------------------------------------------------------------------------
    */
    'channel_sync_enabled'    => (bool) env('INTELLIGENCE_CHANNEL_SYNC_ENABLED', false),
    'v2_metrics_enabled'      => (bool) env('INTELLIGENCE_V2_METRICS', false),
    'v2_opportunity_enabled'  => (bool) env('INTELLIGENCE_V2_OPPORTUNITY', false),
    'public_feedback_enabled' => (bool) env('FEATURE_PUBLIC_FEEDBACK', false),
    'youtube_oauth_enabled'   => (bool) env('FEATURE_YOUTUBE_OAUTH', false),
    'brand_fit_enabled'       => (bool) env('ENABLE_BRAND_FIT', false),
    'predictors_enabled'      => (bool) env('ENABLE_PREDICTORS', false),
    'active_ads_enabled'      => (bool) env('ENABLE_ACTIVE_ADS', false),
    'active_ads_admin_emails' => array_values(array_filter(array_map(
        'strtolower',
        array_map('trim', explode(',', (string) env('ACTIVE_ADS_ADMIN_EMAILS', '')))
    ))),

    'normalization' => [
        'mad_floor'              => (float) env('INTELLIGENCE_MAD_FLOOR', 0.25),
        'min_sample_size'        => (int) env('INTELLIGENCE_MIN_SAMPLE_SIZE', 5),
        'early_monitoring_hours' => (int) env('INTELLIGENCE_EARLY_MONITORING_HOURS', 24),
    ],

    'nlp' => [
        // Empirically calibrated on 84 labeled AR/EN topic pairs (Macro-F1 = 0.7021 vs 0.22 legacy baseline).
        'duplicate_similarity_threshold' => (float) env('INTELLIGENCE_DUP_THETA', 0.14),
        'bigram_weight'                => 0.55,
    ],

    'opportunity' => [
        'demand_gate_min'          => 0.15,
        'demand_gamma'             => 1.2,
        'weights'                  => [
            'breakout'    => 0.40,
            'supply_gap'  => 0.30,
            'channel_gap' => 0.30,
        ],
        'affinity_half_life_months' => 6.0,
        'history_lookback_days'     => 60,
    ],

    'feedback' => [
        'candidate_match_min_sim' => 0.20,
        'max_candidates'          => 3,
        'lookback_days'           => 45,
    ],

    'oauth' => [
        'state_ttl_seconds'       => 600,
        'analytics_latency_hours' => 72,
        'youtube_scopes'          => [
            'https://www.googleapis.com/auth/youtube.readonly',
            'https://www.googleapis.com/auth/yt-analytics.readonly',
        ],
    ],

    'platforms' => [
        'instagram_enabled' => (bool) env('ENABLE_IG', false),
        'facebook_enabled'  => (bool) env('ENABLE_FB', false),
        'tiktok_enabled'    => (bool) env('ENABLE_TIKTOK', false),
    ],

    'predictors' => [
        'best_time_min_24h_snapshots' => 30,
        'topic_min_items'             => 15,
        'format_min_per_bucket'       => 8,
        'outcome_min_evaluated'       => 25,
        'bayes_prior_strength'        => 5.0,
    ],

    'archival' => [
        'periodic_archive_after_days' => 90,
        'batch_size'                  => 500,
    ],

    'youtube' => [
        // Default Google Cloud YouTube Data API v3 project pool = 10,000 units/day.
        // Background server-key syncs stop at this soft ceiling to preserve quota for interactive requests.
        'server_daily_quota_budget'    => (int) env('INTELLIGENCE_YT_SERVER_QUOTA_BUDGET', 8500),
        'max_onboarding_pages_per_job' => (int) env('INTELLIGENCE_YT_ONBOARDING_PAGES_PER_JOB', 3),
        'videos_batch_size'            => 50,
        'milestone_batch_size'         => 50,
        'manual_sync_cooldown_seconds' => (int) env('INTELLIGENCE_YT_MANUAL_COOLDOWN_SEC', 300),
        'job_timeout_seconds'          => 60,
        'lock_lease_seconds'           => 300,
        'unique_for_seconds'           => 900,
        'retry_backoff_seconds'        => [60, 300, 900],
        'max_retries'                  => 3,
    ],
];
