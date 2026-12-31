<?php

namespace App\Services\Intelligence\Contracts;

use App\Models\PlatformConnection;
use App\Services\Intelligence\DTOs\NormalizedAccountDTO;
use App\Services\Intelligence\DTOs\NormalizedContentDTO;

interface PlatformAdapterInterface
{
    public function platform(): string;

    /**
     * Capability flags declared by this adapter (e.g., impressions, ctr, duration, paginated_backfill).
     *
     * @return array<string, bool>
     */
    public function capabilities(): array;

    /**
     * Discover and normalize account metadata for an input handle, URL, or account ID.
     */
    public function discoverAccount(PlatformConnection $connection, string $identifier): NormalizedAccountDTO;

    /**
     * Fetch a bounded page of normalized content items + next cursor for catalog discovery.
     *
     * @return array{
     *     account: ?NormalizedAccountDTO,
     *     items: NormalizedContentDTO[],
     *     next_page_token: ?string,
     *     has_more: bool,
     *     coverage: string,
     *     source_mode: string,
     *     quota_units_spent: int
     * }
     */
    public function fetchContentPage(PlatformConnection $connection, ?string $pageToken = null, int $maxResults = 50): array;

    /**
     * Fetch current normalized metrics for a bounded batch of known external content IDs.
     *
     * @param  string[]  $externalIds
     * @return array{
     *     items: array<string, NormalizedContentDTO>,
     *     missing_ids: string[],
     *     source_mode: string,
     *     quota_units_spent: int
     * }
     */
    public function fetchContentMetrics(PlatformConnection $connection, array $externalIds): array;
}
