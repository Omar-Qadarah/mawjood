<?php

namespace App\Integrations\Prescription;

use Illuminate\Http\UploadedFile;

interface PrescriptionReader
{
    public function read(UploadedFile $file, string $model): array;
}
