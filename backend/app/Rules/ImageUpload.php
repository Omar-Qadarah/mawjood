<?php

namespace App\Rules;

final class ImageUpload
{
    private const FORMATS = 'jpg,jpeg,png,webp';

    public const RULES = ['extensions:'.self::FORMATS, 'image', 'mimes:'.self::FORMATS];
}
