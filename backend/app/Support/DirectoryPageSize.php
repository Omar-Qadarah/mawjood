<?php

namespace App\Support;

final class DirectoryPageSize
{
    public const OPTIONS = [12, 24, 48, 96];
    public const DEFAULT_SIZE = self::OPTIONS[0];

    // Keep older directory clients working without offering their sizes in the UI.
    public const ACCEPTED = [...self::OPTIONS, 10, 20, 50, 100];
}
