<?php

use App\Support\GovernoratePhoto;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('governorates', 'photo_path')) {
            Schema::table('governorates', fn (Blueprint $table) => $table->string('photo_path')->nullable());
        }

        DB::transaction(function () {
            foreach (DB::table('governorates')->whereNotNull('photo_data')->lockForUpdate()->get() as $row) {
                $path = GovernoratePhoto::store($row->photo_data);
                DB::table('governorates')->where('code', $row->code)->update([
                    'photo_path' => $path,
                    'photo_data' => null,
                ]);
            }
        });
    }

    public function down(): void
    {
        DB::transaction(function () {
            foreach (DB::table('governorates')->whereNotNull('photo_path')->lockForUpdate()->get() as $row) {
                DB::table('governorates')->where('code', $row->code)->update([
                    'photo_data' => GovernoratePhoto::read($row->photo_path),
                ]);
            }
        });
        Schema::table('governorates', fn (Blueprint $table) => $table->dropColumn('photo_path'));
    }
};
