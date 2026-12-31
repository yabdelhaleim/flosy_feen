<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'google' => [
        'client_id'        => env('GOOGLE_CLIENT_ID'),
        'client_secret'    => env('GOOGLE_CLIENT_SECRET'),
        'redirect'         => env('GOOGLE_REDIRECT_URI'),
        'youtube_redirect' => env('GOOGLE_YOUTUBE_OAUTH_REDIRECT'),
    ],

    'meta' => [
        'app_id'          => env('META_APP_ID'),
        'app_secret'      => env('META_APP_SECRET'),
        'login_config_id' => env('META_LOGIN_CONFIG_ID'),
    ],

    'tiktok' => [
        'client_key'    => env('TIKTOK_CLIENT_KEY'),
        'client_secret' => env('TIKTOK_CLIENT_SECRET'),
    ],

    'youtube' => [
        'key' => env('YOUTUBE_API_KEY'),
    ],

    'gemini' => [
        'assistant_key' => env('GEMINI_ASSISTANT_KEY'),
        'model' => env('GEMINI_ASSISTANT_MODEL', 'gemini-2.0-flash'),
    ],

];
