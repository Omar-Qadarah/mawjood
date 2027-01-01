<?php

namespace Tests\Unit;

use App\Support\PublicDirectoryCache;
use Tests\TestCase;

final class PublicDirectoryCacheTest extends TestCase
{
    public function test_unconfigured_cache_serves_fresh_data(): void
    {
        config(['directory.password' => null]);
        $cache = new PublicDirectoryCache();
        $this->assertSame([1], $cache->remember('fixture', [], 10, fn () => [1]));
        $this->assertSame([2], $cache->remember('fixture', [], 10, fn () => [2]));
    }

    public function test_private_cache_reuses_only_unchanged_rows_and_scope(): void
    {
        if (! config('directory.password')) {
            $this->markTestSkipped('Requires the isolated directory Redis instance.');
        }
        $cache = new PublicDirectoryCache();
        $key = 'fixture-'.bin2hex(random_bytes(12));
        $rows = [['name' => 'موجود']];
        $this->assertSame([1], $cache->remember($key, $rows, 10, fn () => [1]));
        $this->assertSame([1], $cache->remember($key, $rows, 10, fn () => [2]));
        $this->assertSame([3], $cache->remember($key, [['name' => 'Mawjood']], 10, fn () => [3]));
        $this->assertSame([4], $cache->remember($key.'-new-minute', $rows, 10, fn () => [4]));
    }
}

