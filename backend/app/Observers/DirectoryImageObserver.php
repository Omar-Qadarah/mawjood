<?php

namespace App\Observers;

use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Support\LocalDirectoryImages;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\PhpExecutableFinder;
use Throwable;

final class DirectoryImageObserver
{
    public function saved(Pharmacy|Medicine $model): void
    {
        $photos = $model instanceof Pharmacy ? ['cover_photo_path', 'profile_photo_path'] : ['package_photo_path', 'demo_photos'];
        $status = $model instanceof Pharmacy ? ['status'] : ['catalog_status', 'package_photo_removed'];
        if ($model->wasChanged($photos) || (($model->wasRecentlyCreated || $model->wasChanged($status))
            && array_filter($model->only($photos)))) {
            $this->schedule($model);
        }
    }

    public function deleted(Pharmacy|Medicine $model): void
    {
        $this->schedule($model);
    }

    private function schedule(Pharmacy|Medicine $model): void
    {
        if (! LocalDirectoryImages::configuredRoot()) {
            return;
        }

        $type = $model instanceof Pharmacy ? 'pharmacy' : 'medicine';
        $id = $model->getKey();
        DB::afterCommit(static function () use ($type, $id): void {
            try {
                // A standalone CLI process keeps GD work off the single-threaded local server.
                $php = (new PhpExecutableFinder)->find(false);
                $null = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
                $process = proc_open(
                    [$php, base_path('artisan'), 'directory:warm-images', '--'.$type.'='.$id],
                    [['file', $null, 'r'], ['file', $null, 'a'], ['file', $null, 'a']],
                    $pipes, base_path(), null, ['bypass_shell' => true]
                );
                if (! is_resource($process)) {
                    throw new \RuntimeException('Could not start image preparation.');
                }
                // proc_close would wait for the worker to finish.
                unset($process);
            } catch (Throwable $exception) {
                report($exception);
            }
        });
    }
}
