<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Intelligence\BrandFitScoringService;
use Illuminate\Http\Request;

class BrandFitController extends Controller
{
    public function __construct(protected BrandFitScoringService $brandFit)
    {
    }

    public function evaluate(Request $request)
    {
        if (!config('intelligence.brand_fit_enabled')) {
            return response()->json([
                'status'  => 'error',
                'message' => 'محرك التوافق التجاري (Brand Fit) موقوف حالياً عبر الإعدادات.',
            ], 403);
        }

        $result = $this->brandFit->evaluateForUser((int) $request->user()->id);

        return response()->json([
            'status' => 'success',
            'data'   => $result,
        ]);
    }
}
