<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Intelligence\BestTimePredictorService;
use Illuminate\Http\Request;

class PredictiveIntelligenceController extends Controller
{
    public function __construct(protected BestTimePredictorService $predictor)
    {
    }

    public function index(Request $request)
    {
        $platform = strtolower(trim((string) $request->query('platform', 'youtube')));
        if (!in_array($platform, ['youtube', 'instagram', 'facebook', 'tiktok'], true)) {
            $platform = 'youtube';
        }

        return response()->json([
            'status' => 'success',
            'data'   => $this->predictor->predictForUser((int) $request->user()->id, $platform),
        ]);
    }
}
