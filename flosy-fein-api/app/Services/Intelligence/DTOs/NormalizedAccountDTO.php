<?php

namespace App\Services\Intelligence\DTOs;

use InvalidArgumentException;

final class NormalizedAccountDTO
{
    /**
     * @param  array<string, mixed>  $metadata
     */
    public function __construct(
        public readonly string $platform,
        public readonly string $externalAccountId,
        public readonly ?string $accountHandle,
        public readonly ?string $accountName,
        public readonly string $accountType,
        public readonly ?string $timezone,
        public readonly string $sourceMode,
        public readonly array $metadata = [],
    ) {
        if (trim($platform) === '' || trim($externalAccountId) === '' || trim($sourceMode) === '') {
            throw new InvalidArgumentException('NormalizedAccountDTO requires platform, externalAccountId, and sourceMode.');
        }
    }
}
