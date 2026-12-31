<?php

namespace App\Services\Intelligence\DTOs;

use Carbon\CarbonImmutable;
use InvalidArgumentException;

final class NormalizedContentDTO
{
    /**
     * @param  array<string, mixed>  $discoveryMetadata
     */
    public function __construct(
        public readonly string $platform,
        public readonly string $externalId,
        public readonly ?string $externalAccountId,
        public readonly string $title,
        public readonly string $url,
        public readonly ?string $description,
        public readonly ?CarbonImmutable $publishedAt,
        public readonly ?int $durationSec,
        public readonly string $format,
        public readonly bool $isLiveStream,
        public readonly ?int $views,
        public readonly ?int $likes,
        public readonly ?int $comments,
        public readonly string $sourceMode,
        public readonly array $discoveryMetadata = [],
    ) {
        if (trim($platform) === '' || trim($externalId) === '' || trim($url) === '' || trim($title) === '' || trim($sourceMode) === '') {
            throw new InvalidArgumentException('NormalizedContentDTO requires non-empty platform, externalId, url, title, and sourceMode.');
        }
    }

    /**
     * Payload fragment safe for Phase 1 ContentSnapshotRecorder::$itemData.
     *
     * @return array<string, mixed>
     */
    public function toRecorderItemData(string $ownershipScope, ?string $discoverySource = null): array
    {
        return [
            'platform'            => $this->platform,
            'ownership_scope'     => $ownershipScope,
            'discovery_source'    => $discoverySource ?? $this->sourceMode,
            'external_account_id' => $this->externalAccountId,
            'format'              => $this->format,
            'external_id'         => $this->externalId,
            'url'                 => $this->url,
            'title_or_caption'    => $this->title,
            'duration_sec'        => $this->durationSec,
            'published_at'        => $this->publishedAt?->toIso8601String(),
        ];
    }

    /**
     * Payload fragment preserving NULL for unavailable metrics (never coerced to 0).
     *
     * @return array<string, mixed>
     */
    public function toRecorderMetricsData(): array
    {
        return [
            'source_mode'           => $this->sourceMode,
            'metric_schema_version' => 'v1',
            'views'                 => $this->views,
            'likes'                 => $this->likes,
            'comments'              => $this->comments,
            'platform_extras_json'  => $this->discoveryMetadata ?: null,
        ];
    }
}
