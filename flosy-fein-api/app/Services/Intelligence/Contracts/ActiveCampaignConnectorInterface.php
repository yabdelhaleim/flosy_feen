<?php

namespace App\Services\Intelligence\Contracts;

use App\Models\ActiveAdOpportunity;
use Illuminate\Support\Collection;

interface ActiveCampaignConnectorInterface
{
    public function providerName(): string;

    /**
     * Fetch verified, non-expired active advertising opportunities.
     *
     * @return Collection<int, ActiveAdOpportunity>
     */
    public function fetchActiveCampaigns(?string $platform = null): Collection;
}
