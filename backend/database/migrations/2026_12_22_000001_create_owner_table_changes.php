<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // The zero row serializes writers per pharmacy and topic until commit.
    // Every other row keeps only the latest version, even after deletion.
    private const SOURCES = [
        'inventory_items' => ['inventory', '@.id', '@.pharmacy_id'],
        'inventory_batches' => ['inventory', '@.inventory_item_id', '(SELECT pharmacy_id FROM inventory_items WHERE id = @.inventory_item_id)'],
        'inventory_movements' => ['inventory', '(SELECT inventory_item_id FROM inventory_batches WHERE id = @.batch_id)', '(SELECT pharmacy_id FROM inventory_items WHERE id = item_key)'],
        'reservations' => ['reservations', '@.id', '@.pharmacy_id'],
        'reservation_items' => ['reservations', '@.reservation_id', '@.pharmacy_id'],
        'reservation_sandbox_payments' => ['reservations', '@.reservation_id', '(SELECT pharmacy_id FROM reservations WHERE id = @.reservation_id)'],
    ];

    public function up(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            return;
        }

        Schema::create('owner_table_changes', function (Blueprint $table) {
            $table->unsignedBigInteger('pharmacy_id');
            $table->string('topic', 16);
            $table->unsignedBigInteger('record_id');
            $table->unsignedBigInteger('version');
            $table->primary(['pharmacy_id', 'topic', 'record_id']);
            $table->index(['pharmacy_id', 'topic', 'version'], 'owner_changes_since');
        });

        try {
            foreach (self::SOURCES as $table => [$topic, $id, $site]) {
                foreach (['INSERT', 'UPDATE', 'DELETE'] as $event) {
                    $record = $event === 'DELETE' ? 'OLD' : 'NEW';
                    $body = $this->mark($topic, $id, $site, $record);
                    if ($event === 'UPDATE') {
                        $keys = str_replace('@', 'OLD', "$id, $site");
                        $next = str_replace('@', 'NEW', "$id, $site");
                        $body .= " IF NOT (($keys) <=> ($next)) THEN ".$this->mark($topic, $id, $site, 'OLD').' END IF;';
                    }
                    DB::unprepared("CREATE TRIGGER track_{$table}_{$event} AFTER {$event} ON {$table}
                        FOR EACH ROW BEGIN
                            DECLARE item_key, site_key, seq BIGINT UNSIGNED;
                            {$body}
                        END");
                }
            }
        } catch (Throwable $error) {
            $this->down();
            throw $error;
        }
    }

    private function mark(string $topic, string $id, string $site, string $record): string
    {
        return str_replace('@', $record, "
            SET item_key = $id;
            SET site_key = $site;
            IF site_key IS NOT NULL AND item_key IS NOT NULL THEN
                INSERT INTO owner_table_changes VALUES (site_key, '$topic', 0, 1)
                    ON DUPLICATE KEY UPDATE version = version + 1;
                SELECT version INTO seq FROM owner_table_changes
                    WHERE pharmacy_id = site_key AND topic = '$topic' AND record_id = 0;
                INSERT INTO owner_table_changes VALUES (site_key, '$topic', item_key, seq)
                    ON DUPLICATE KEY UPDATE version = seq;
            END IF;
        ");
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'mysql') {
            return;
        }
        foreach (array_keys(self::SOURCES) as $table) {
            foreach (['INSERT', 'UPDATE', 'DELETE'] as $event) {
                DB::unprepared("DROP TRIGGER IF EXISTS track_{$table}_{$event}");
            }
        }
        Schema::dropIfExists('owner_table_changes');
    }
};
