<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DashboardService;
use Illuminate\Http\Request;

class SummaryController extends Controller
{
    public function __construct(private DashboardService $dashboardService)
    {
    }

    /**
     * GET /api/summary — مصدر الحقيقة الموحد لـ النهاردة، الفلوس، وخطتي
     */
    public function index(Request $request)
    {
        return response()->json([
            'status' => 'success',
            'data'   => $this->dashboardService->getUnifiedSummary($request->user()),
        ]);
    }
}
