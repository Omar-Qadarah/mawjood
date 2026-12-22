<?php

namespace Tests\Feature;

use App\Actions\Reservation\ReviewReservationAction;
use App\Enums\InventoryBatchStatus;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use App\Models\InventoryItem;
use App\Models\Reservation;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CreateReservationTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/reservations';

    public function test_creation_holds_unexpired_stock_by_earliest_expiry_without_a_ledger_movement(): void
    {
        [$customer, $tablets, $liquid] = $this->stock();
        $this->actingAs($customer, 'web');
        $today = today('Asia/Amman');
        $later = $tablets->batches()->where('batch_no', 'DEMO-PAR-01')->sole();
        $earlier = $tablets->batches()->where('batch_no', 'DEMO-PAR-02')->sole();
        $later->update(['quantity_held' => 4, 'expiry_date' => $today->copy()->addDays(2)->toDateString()]);
        $earlier->update(['expiry_date' => $today->toDateString()]);
        foreach ([
            [InventoryBatchStatus::Active, $today->copy()->subDay()->toDateString()],
            [InventoryBatchStatus::Quarantined, $today->toDateString()],
        ] as [$status, $date]) {
            $tablets->batches()->create([
                'batch_no' => $status->value, 'status' => $status, 'expiry_date' => $date,
                'quantity_on_hand' => 100,
            ]);
        }

        $payload = $this->payload($tablets, 30);
        $payload['items'][] = ['inventory_item_id' => $liquid->id, 'quantity' => 2];
        $response = $this->postJson(self::ENDPOINT, $payload)->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonCount(2, 'data.items')
            ->assertJsonMissingPath('data.idempotency_key')
            ->assertJsonMissingPath('data.pickup_code_hash');
        $data = $response->json('data');
        $this->assertSame(10, strlen($data['code']));
        $this->assertSame(1800, strtotime($data['response_deadline']) - strtotime($data['status_changed_at']));
        $lines = collect($data['items'])->keyBy('inventory_item_id');
        $this->assertSame('2.250', $lines[$tablets->id]['unit_price']);
        $this->assertStringContainsString('Demo Paracetamol Tablets', $lines[$tablets->id]['medicine_name_snapshot']);
        $this->assertSame($tablets->medicine->name_ar, $lines[$tablets->id]['medicine_name_ar']);

        $payload['items'] = array_reverse($payload['items']);
        $this->postJson(self::ENDPOINT, $payload)->assertOk()->assertJsonPath('data.id', $data['id']);
        $payload['items'][0]['quantity'] = 3;
        $this->postJson(self::ENDPOINT, $payload)->assertConflict();

        $this->assertDatabaseCount('reservations', 1);
        $this->assertDatabaseCount('reservation_items', 2);
        $this->assertDatabaseCount('batch_allocations', 3);
        $this->assertDatabaseHas('batch_allocations', ['batch_id' => $earlier->id, 'quantity' => 24, 'status' => 'held']);
        $this->assertDatabaseHas('batch_allocations', ['batch_id' => $later->id, 'quantity' => 6, 'status' => 'held']);
        $this->assertSame(48, $later->fresh()->quantity_on_hand);
        $this->assertSame(10, $later->fresh()->quantity_held);
        $this->assertSame(24, $earlier->fresh()->quantity_held);
        $this->assertDatabaseCount('inventory_movements', 4);
        $this->assertDatabaseHas('audit_logs', ['action' => 'reservation.created', 'subject_id' => $data['id'], 'actor_id' => $customer->id]);

        $this->getJson('/api/v1/medicines/search?search=Demo+Paracetamol+Tablets')->assertOk()
            ->assertJsonPath('data.0.available_quantity', 38);
    }

    public function test_customer_can_quote_and_send_more_than_one_hundred_medicines(): void
    {
        [$customer, $tablets] = $this->stock();
        $payload = $this->payload($tablets, 1);
        $medicine = $tablets->medicine;
        $stock = $tablets->pharmacy->inventoryItems();
        for ($index = 1; $index <= 100; $index++) {
            $package = $medicine->replicate()->fill(['name_en' => 'Large draft package '.$index]);
            $package->save();
            $listing = $stock->create(['medicine_id' => $package->id, 'selling_price' => '2.250', 'is_listed' => true]);
            $listing->batches()->create([
                'batch_no' => 'LARGE-DRAFT', 'status' => InventoryBatchStatus::Active,
                'expiry_date' => today('Asia/Amman')->addMonth()->toDateString(), 'quantity_on_hand' => 2,
            ]);
            $payload['items'][] = ['inventory_item_id' => $listing->id, 'quantity' => 1];
        }

        $this->actingAs($customer, 'web')->postJson(self::ENDPOINT.'/quote', $payload)->assertOk()
            ->assertJsonPath('data.subtotal', '227.250');
        $this->assertDatabaseEmpty('reservations');
        $this->assertDatabaseEmpty('batch_allocations');

        $this->postJson(self::ENDPOINT, $payload)->assertCreated()->assertJsonCount(101, 'data.items');
        $this->assertDatabaseCount('reservations', 1);
        $this->assertDatabaseCount('batch_allocations', 101);
    }

    public function test_zero_quantity_does_not_create_a_reservation_or_hold_stock(): void
    {
        [$customer, $tablets] = $this->stock();
        $this->actingAs($customer, 'web')->postJson(self::ENDPOINT, $this->payload($tablets, 0))
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');

        $this->assertDatabaseEmpty('reservations');
        $this->assertDatabaseEmpty('batch_allocations');
        $this->assertSame(0, (int) $tablets->batches()->sum('quantity_held'));
    }

    public function test_insufficient_stock_on_any_line_leaves_all_stock_and_records_unchanged(): void
    {
        [$customer, $tablets, $liquid] = $this->stock();
        $payload = $this->payload($tablets, 5);
        $payload['items'][] = ['inventory_item_id' => $liquid->id, 'quantity' => 100];

        $this->actingAs($customer, 'web')->postJson(self::ENDPOINT, $payload)->assertConflict();

        $this->assertSame(0, (int) $tablets->batches()->sum('quantity_held'));
        $this->assertSame(0, (int) $liquid->batches()->sum('quantity_held'));
        $this->assertDatabaseCount('reservations', 0);
        $this->assertDatabaseCount('reservation_items', 0);
        $this->assertDatabaseCount('batch_allocations', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_customer_can_only_use_their_own_prescription_and_have_three_active_reservations(): void
    {
        [$customer, $tablets] = $this->stock();
        $other = User::factory()->create();
        $otherPrescription = DB::table('prescriptions')->insertGetId(['user_id' => $other->id, 'status' => 'uploaded']);
        $ownPrescription = DB::table('prescriptions')->insertGetId(['user_id' => $customer->id, 'status' => 'uploaded']);
        $this->actingAs($customer, 'web');

        $payload = $this->payload($tablets, 1);
        $this->postJson(self::ENDPOINT, $payload + ['prescription_id' => $otherPrescription])
            ->assertUnprocessable()->assertJsonValidationErrors('prescription_id');

        for ($number = 1; $number <= 3; $number++) {
            $payload['idempotency_key'] = 'request-'.$number;
            $this->postJson(self::ENDPOINT, $payload + ['prescription_id' => $ownPrescription])
                ->assertCreated()->assertJsonPath('data.prescription_id', $ownPrescription);
        }

        $this->postJson(self::ENDPOINT, $payload + ['prescription_id' => $ownPrescription])->assertOk();
        $payload['idempotency_key'] = 'request-four';
        $this->postJson(self::ENDPOINT, $payload)->assertConflict()->assertJsonPath('code', 'active_reservation_limit');
        $this->assertDatabaseCount('reservations', 3);
        $this->assertSame(3, (int) $tablets->batches()->sum('quantity_held'));

        $this->travel(31)->minutes();
        $this->postJson(self::ENDPOINT, $payload)->assertCreated();
    }

    public function test_requests_cannot_mix_pharmacies_or_reserve_unlisted_stock(): void
    {
        [$customer, $tablets, $liquid] = $this->stock();
        $pharmacy = $tablets->pharmacy;
        $other = $pharmacy->replicate();
        $other->license_no = 'OTHER-TEST-PHARMACY';
        $other->save();
        $foreignItem = $other->inventoryItems()->create(['medicine_id' => $liquid->medicine_id, 'selling_price' => '1.000']);
        $this->actingAs($customer, 'web');

        $payload = $this->payload($tablets, 1);
        $payload['items'][] = ['inventory_item_id' => $foreignItem->id, 'quantity' => 1];
        $this->postJson(self::ENDPOINT, $payload)->assertUnprocessable()->assertJsonValidationErrors('items');
        $tablets->update(['is_listed' => false]);
        $this->postJson(self::ENDPOINT, $this->payload($tablets, 1))->assertUnprocessable()->assertJsonValidationErrors('items');
        $pharmacy->status = PharmacyStatus::Suspended;
        $pharmacy->save();
        $this->postJson(self::ENDPOINT, $this->payload($liquid, 1))->assertUnprocessable()->assertJsonValidationErrors('pharmacy_id');
        $this->assertDatabaseCount('reservations', 0);
    }

    public function test_reservation_creation_requires_a_customer_session(): void
    {
        $this->postJson(self::ENDPOINT)->assertUnauthorized();
        [, $tablets] = $this->stock();
        $admin = User::where('platform_role', PlatformRole::Admin->value)->sole();
        $this->actingAs($admin, 'web')->postJson(self::ENDPOINT, $this->payload($tablets, 1))->assertForbidden();
    }

    public function test_reservation_can_save_a_remaining_medicine_without_strength(): void
    {
        [$customer, $tablets] = $this->stock();
        $remainder = ['name' => 'Paracetamol', 'quantity' => 2];

        $this->actingAs($customer, 'web')->postJson(self::ENDPOINT, $this->payload($tablets, 1) + ['remaining_items' => [$remainder]])
            ->assertCreated()->assertJsonPath('data.prescription_remainder.items.0', [
                'name' => 'Paracetamol', 'strength' => '', 'quantity' => 2,
            ]);
    }

    public function test_continuing_one_line_keeps_the_other_medicines_and_excludes_both_pharmacies(): void
    {
        [$customer, $tablets, $liquid] = $this->stock();
        $second = $tablets->pharmacy->replicate();
        $second->license_no = 'TEST-SINGLE-LINE';
        $second->save();
        $listing = $liquid->replicate();
        $listing->pharmacy_id = $second->id;
        $listing->save();
        $batch = $liquid->batches()->sole()->replicate();
        $batch->inventory_item_id = $listing->id;
        $batch->save();

        $other = ['name' => 'Demo Missing Pack', 'strength' => '10 mg', 'quantity' => 3];
        $chosen = ['name' => 'Paracetamol', 'strength' => '120 mg/5 mL', 'quantity' => 2];
        $this->actingAs($customer, 'web');
        $first = $this->postJson(self::ENDPOINT, $this->payload($tablets, 1) + [
            'remaining_items' => [$other, $chosen],
        ])->assertCreated()->json('data');
        $saved = $first['prescription_remainder'];
        $this->postJson('/api/v1/prescriptions/pharmacies', [
            'group_by' => 'pharmacy', 'items' => [$saved['items'][1]], 'search' => $chosen['name'],
            'matches' => 'include', 'exclude_pharmacy_ids' => $saved['exclude_pharmacy_ids'],
        ])->assertOk()->assertJsonPath('matches.total', 1)->assertJsonPath('data.0.id', $second->id);
        $next = $this->postJson(self::ENDPOINT, array_replace($this->payload($listing, 2), [
            'continued_from_reservation_id' => $first['id'], 'continuation_version' => $saved['version'],
            'remaining_items' => [$other], 'idempotency_key' => 'one-line',
        ]))->assertCreated()->json('data.id');
        $this->getJson(self::ENDPOINT.'/'.$next)->assertOk()
            ->assertJsonPath('data.prescription_remainder.items', [$other])
            ->assertJsonPath('data.prescription_remainder.exclude_pharmacy_ids', [$tablets->pharmacy_id, $second->id]);
    }

    public function test_saved_prescription_search_is_encrypted_private_and_can_only_be_continued_once(): void
    {
        [$customer, $tablets, $liquid] = $this->stock();
        $secondPharmacy = $tablets->pharmacy->replicate();
        $secondPharmacy->license_no = 'TEST-PRESCRIPTION-CONTINUATION';
        $secondPharmacy->save();
        $listing = $liquid->replicate();
        $listing->pharmacy_id = $secondPharmacy->id;
        $listing->save();
        $batch = $liquid->batches()->sole()->replicate();
        $batch->inventory_item_id = $listing->id;
        $batch->save();

        $remainder = [['name' => 'Paracetamol', 'strength' => '120 mg/5 mL', 'quantity' => 2]];
        $first = $this->payload($tablets, 1) + ['remaining_items' => $remainder];
        $this->actingAs($customer, 'web');
        $id = $this->postJson(self::ENDPOINT, $first)->assertCreated()
            ->assertJsonPath('data.prescription_remainder.items', $remainder)->json('data.id');
        $this->assertStringNotContainsString('Paracetamol', DB::table('reservations')->where('id', $id)->value('prescription_remainder'));
        $saved = $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()->assertJsonPath('data.prescription_remainder.items', $remainder)->json('data.prescription_remainder');
        $this->getJson(self::ENDPOINT)->assertOk()->assertJsonPath('data.0.can_resume_prescription', true);

        $this->postJson('/api/v1/prescriptions/pharmacies', [
            'group_by' => 'pharmacy', 'items' => $saved['items'], 'exclude_pharmacy_ids' => $saved['exclude_pharmacy_ids'],
            'include_map' => true, 'in_stock' => '0', 'sort' => 'rating', 'radius' => 'all',
        ])->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $secondPharmacy->id)
            ->assertJsonPath('data.0.prescription_items.0.selected_listing_id', $listing->id)
            ->assertJsonPath('data.0.prescription_items.0.quantity', 2)
            ->assertJsonCount(1, 'map_points')->assertJsonPath('map_points.0.id', $secondPharmacy->id);

        $followup = $this->payload($listing, 2) + ['continued_from_reservation_id' => $id, 'continuation_version' => $saved['version']];
        $followup['idempotency_key'] = 'continuation';
        $samePharmacy = array_replace($followup, $this->payload($tablets, 1), ['idempotency_key' => 'same-site']);
        $this->postJson(self::ENDPOINT, $samePharmacy)->assertConflict();
        $this->postJson(self::ENDPOINT, $followup)->assertCreated()->assertJsonPath('data.prescription_remainder', null);
        $this->postJson(self::ENDPOINT, $followup)->assertOk();
        $this->postJson(self::ENDPOINT, array_replace($followup, ['idempotency_key' => 'duplicate-continuation']))->assertConflict();
        $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()->assertJsonPath('data.prescription_remainder', null);
        $this->getJson(self::ENDPOINT)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonCount(2, 'data.0.linked_reservations')
            ->assertJsonPath('data.0.remaining_items', []);

        $second = \App\Models\Reservation::where('continued_from_reservation_id', $id)->sole();
        $second->update(['status' => \App\Enums\ReservationStatus::Cancelled]);
        $this->getJson(self::ENDPOINT)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.linked_reservations.1.status', 'cancelled')
            ->assertJsonPath('data.0.remaining_items.0.quantity', 2)
            ->assertJsonPath('data.0.resume_from_id', $second->id);
        $retry = $this->getJson(self::ENDPOINT.'/'.$second->id)->assertOk()
            ->assertJsonPath('data.prescription_remainder.exclude_pharmacy_ids', [$tablets->pharmacy_id])
            ->json('data.prescription_remainder');
        $this->postJson(self::ENDPOINT, array_replace($followup, [
            'idempotency_key' => 'retry-failed',
            'continued_from_reservation_id' => $second->id,
            'continuation_version' => $retry['version'],
        ]))->assertCreated();
        $this->getJson(self::ENDPOINT)->assertOk()->assertJsonCount(3, 'data.0.linked_reservations')
            ->assertJsonPath('data.0.remaining_items', []);



        app('auth')->forgetGuards();
        $other = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($other, 'web')->getJson(self::ENDPOINT.'/'.$id)->assertNotFound();
        $this->postJson(self::ENDPOINT, $followup)->assertNotFound();
        $this->assertDatabaseCount('reservations', 3);
    }

    public function test_standalone_decline_can_only_be_retried_once_at_another_pharmacy(): void
    {
        [$customer, $tablets] = $this->stock();
        $alternate = $tablets->pharmacy->replicate();
        $alternate->license_no = 'TEST-STANDALONE-RETRY';
        $alternate->save();
        $listing = $tablets->replicate();
        $listing->pharmacy_id = $alternate->id;
        $listing->save();
        $listing->batches()->create([
            'batch_no' => 'RETRY-PARTIAL', 'status' => InventoryBatchStatus::Active,
            'expiry_date' => today('Asia/Amman')->addMonth(), 'quantity_on_hand' => 1,
        ]);

        $this->actingAs($customer, 'web');
        $id = $this->postJson(self::ENDPOINT, $this->payload($tablets, 3))->assertCreated()
            ->assertJsonPath('data.prescription_remainder', null)->json('data.id');
        $source = Reservation::findOrFail($id);
        app(ReviewReservationAction::class)->execute($source, $customer, ReservationStatus::Rejected, ReservationDeclineReason::InsufficientStock);

        $items = [['name' => $tablets->medicine->name_en, 'strength' => $tablets->medicine->strength_text, 'quantity' => 3]];
        $this->getJson(self::ENDPOINT.'?status=past')->assertOk()->assertJsonPath('data.0.can_resume_prescription', true);
        $retry = $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()
            ->assertJsonPath('data.reusable_pickup_documents', false)
            ->assertJsonPath('data.prescription_remainder.items', $items)
            ->assertJsonPath('data.prescription_remainder.requires_review', false)
            ->assertJsonPath('data.prescription_remainder.exclude_pharmacy_ids', [$tablets->pharmacy_id])
            ->json('data.prescription_remainder');
        $this->postJson('/api/v1/prescriptions/pharmacies', [
            'items' => $items, 'exclude_pharmacy_ids' => $retry['exclude_pharmacy_ids'],
        ])->assertOk()->assertJsonPath('meta.match_type', 'partial')
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.pharmacy.id', $alternate->id);

        $payload = $this->payload($listing, 1) + [
            'continued_from_reservation_id' => $id,
            'continuation_version' => $retry['version'],
            'remaining_items' => [array_replace($items[0], ['quantity' => 2])],
        ];
        $payload['idempotency_key'] = 'first-retry';
        $this->postJson(self::ENDPOINT, array_replace($payload, [
            'pharmacy_id' => $tablets->pharmacy_id, 'items' => $this->payload($tablets, 1)['items'],
        ]))->assertConflict();
        $this->postJson(self::ENDPOINT, array_replace($payload, ['continuation_version' => str_repeat('a', 64)]))->assertConflict();
        $this->postJson(self::ENDPOINT, $payload)->assertCreated()->assertJsonPath('data.prescription_remainder.items.0.quantity', 2);
        $this->postJson(self::ENDPOINT, $payload)->assertOk();
        $this->postJson(self::ENDPOINT, array_replace($payload, ['idempotency_key' => 'second-retry']))->assertConflict();

        $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()->assertJsonPath('data.prescription_remainder', null);
        $this->getJson(self::ENDPOINT)->assertOk()
            ->assertJsonCount(2, 'data.0.linked_reservations')
            ->assertJsonPath('data.0.linked_reservations.0.decline_message', 'Insufficient stock')
            ->assertJsonPath('data.0.remaining_items.0.quantity', 2);
        $this->getJson(self::ENDPOINT.'?status=past')->assertOk()->assertJsonCount(0, 'data');

        $this->app['auth']->forgetGuards();
        $other = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($other, 'web')->getJson(self::ENDPOINT.'/'.$id)->assertNotFound();
        $this->postJson(self::ENDPOINT, $payload)->assertNotFound();
    }

    public function test_legacy_decline_only_auto_searches_when_all_saved_lines_are_usable(): void
    {
        [$customer, $tablets, $liquid] = $this->stock();
        $this->actingAs($customer, 'web');
        $payload = $this->payload($tablets, 1);
        $payload['items'][] = ['inventory_item_id' => $liquid->id, 'quantity' => 2];
        $id = $this->postJson(self::ENDPOINT, $payload)->assertCreated()->json('data.id');
        $source = Reservation::findOrFail($id);
        app(ReviewReservationAction::class)->execute($source, $customer, ReservationStatus::Rejected, ReservationDeclineReason::Other);
        $source->items()->where('inventory_item_id', $liquid->id)->update(['medicine_name_snapshot' => 'Old suspension label']);

        $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()
            ->assertJsonPath('data.prescription_remainder.requires_review', true)
            ->assertJsonCount(2, 'data.prescription_remainder.items')
            ->assertJsonPath('data.prescription_remainder.items.1.name', 'Old suspension label')
            ->assertJsonPath('data.prescription_remainder.items.1.strength', '')
            ->assertJsonPath('data.prescription_remainder.items.1.quantity', 2);
        $source->items()->where('inventory_item_id', $tablets->id)->update(['medicine_name_snapshot' => 'Old tablets label']);
        $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()->assertJsonPath('data.prescription_remainder', null);
        $this->getJson(self::ENDPOINT.'?status=past')->assertOk()->assertJsonPath('data.0.can_resume_prescription', false);
    }

    #[DataProvider('closedStandaloneScenarios')]
    public function test_expired_or_cancelled_standalone_pickup_can_be_rebooked_at_the_original_pharmacy(
        bool $confirmed,
        bool $expires,
        ?string $paymentState,
    ): void {
        [$customer, $tablets] = $this->stock();
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($tablets->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $this->actingAs($customer, 'web');
        $id = $this->postJson(self::ENDPOINT, $this->payload($tablets, 3))->assertCreated()->json('data.id');
        $source = Reservation::findOrFail($id);
        if ($confirmed) {
            $source = app(ReviewReservationAction::class)->execute($source, $owner, ReservationStatus::Confirmed, null);
        }
        $payment = $paymentState === null ? null : $source->sandboxPayment()->create([
            'checkout_key' => '902cdaa4-6d35-4815-8940-4ab02fa30a08',
            'stripe_session_id' => 'cs_test_original_checkout',
            'usd_cents' => 400,
            'expires_at' => now()->addHours(4),
            'paid_at' => $paymentState === 'paid' ? now() : null,
        ]);
        $originalPayment = $payment?->fresh()->getRawOriginal();
        $payload = array_replace($this->payload($tablets, 3), ['idempotency_key' => 'closed-retry']) + [
            'continued_from_reservation_id' => $id,
            'continuation_version' => str_repeat('a', 64),
        ];

        if ($expires) {
            $this->travelTo($confirmed ? $source->pickup_deadline : $source->response_deadline);
            $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()->assertJsonPath('data.prescription_remainder', null);
            $this->getJson(self::ENDPOINT)->assertOk()->assertJsonPath('data.0.standalone_retry', false);
            $this->postJson(self::ENDPOINT, $payload)->assertConflict();
            $this->assertSame(3, (int) $tablets->batches()->sum('quantity_held'));
            $this->artisan('reservations:expire')->expectsOutput('Expired 1 reservation(s).')->assertSuccessful();
        } elseif ($confirmed) {
            $this->app['auth']->forgetGuards();
            $this->actingAs($owner, 'web')->postJson('/api/v1/pharmacy-operations/reservations/'.$id.'/cancel')->assertOk();
            $this->app['auth']->forgetGuards();
            $this->actingAs($customer, 'web');
        } else {
            $this->postJson(self::ENDPOINT.'/'.$id.'/cancel', ['reason' => 'other'])->assertOk();
        }

        $this->assertSame(0, (int) $tablets->batches()->sum('quantity_held'));
        $this->getJson(self::ENDPOINT.'?status=past')->assertOk()
            ->assertJsonPath('data.0.standalone_retry', true)->assertJsonPath('data.0.can_resume_prescription', true);
        $retry = $this->getJson(self::ENDPOINT.'/'.$id)->assertOk()
            ->assertJsonPath('data.prescription_remainder.items.0.quantity', 3)
            ->assertJsonPath('data.prescription_remainder.exclude_pharmacy_ids', [])->json('data.prescription_remainder');
        $this->postJson('/api/v1/prescriptions/pharmacies', ['items' => $retry['items']])->assertOk()
            ->assertJsonPath('data.0.pharmacy.id', $tablets->pharmacy_id);

        $payload['continuation_version'] = $retry['version'];
        $replacementId = $this->postJson(self::ENDPOINT, $payload)->assertCreated()->json('data.id');
        $this->postJson(self::ENDPOINT, array_replace($payload, ['idempotency_key' => 'second-closed-retry']))->assertConflict();
        $this->getJson(self::ENDPOINT)->assertOk()
            ->assertJsonPath('data.0.linked_reservations.0.status', $expires ? 'expired' : 'cancelled')
            ->assertJsonPath('data.0.linked_reservations.1.status', 'pending');
        $this->assertSame(3, (int) $tablets->batches()->sum('quantity_held'));
        $this->assertDatabaseMissing('reservation_sandbox_payments', ['reservation_id' => $replacementId]);
        if ($payment !== null) {
            $this->assertSame($originalPayment, $payment->fresh()->getRawOriginal());
        }
    }

    public static function closedStandaloneScenarios(): array
    {
        return [
            'customer cancellation' => [false, false, null],
            'pharmacy cancellation with an open test checkout' => [true, false, 'open'],
            'response deadline' => [false, true, null],
            'pickup deadline with a paid test checkout' => [true, true, 'paid'],
        ];
    }

    public function test_multi_item_cash_pickup_is_consistent_across_all_three_portals(): void
    {
        [$customer, $tablets, $liquid] = $this->stock();
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($tablets->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $admin = User::where('platform_role', PlatformRole::Admin->value)->sole();
        $payload = $this->payload($tablets, 2);
        $payload['items'][] = ['inventory_item_id' => $liquid->id, 'quantity' => 1];
        $id = $this->actingAs($customer, 'web')->postJson(self::ENDPOINT, $payload)
            ->assertCreated()->assertJsonPath('data.status', 'pending')->assertJsonCount(2, 'data.items')->json('data.id');
        $detail = self::ENDPOINT.'/'.$id;
        $operation = '/api/v1/pharmacy-operations/reservations/'.$id;

        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->patchJson($operation, ['status' => 'confirmed'])->assertOk();
        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->getJson('/api/v1/customer/notifications')->assertOk()
            ->assertJsonFragment(['event' => 'confirmed', 'reservation_id' => $id]);
        $code = $this->postJson($detail.'/pickup-code', ['payment_method' => 'cash'])->assertCreated()->json('data.pickup_code');

        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->postJson($operation.'/complete', ['pickup_code' => $code])
            ->assertOk()->assertJsonPath('data.status', 'completed')->assertJsonPath('data.payment_status', 'cash_paid');
        $this->app['auth']->forgetGuards();
        $this->actingAs($admin, 'web')->getJson('/api/v1/admin/reservations/'.$id)->assertOk()
            ->assertJsonPath('data.status', 'completed')->assertJsonPath('data.payment_status', 'cash_paid');
        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->getJson($detail)->assertOk()
            ->assertJsonPath('data.payment_status', 'cash_paid')->assertJsonMissingPath('data.pickup_code');
        $this->get($detail.'/receipt')->assertOk()->assertHeader('content-type', 'application/pdf');
        $this->postJson($detail.'/rating', ['score' => 5, 'comment' => 'استلام سريع'])->assertOk()
            ->assertJsonPath('data.pharmacy_score', 5);
        $this->assertDatabaseMissing('reservation_sandbox_payments', ['reservation_id' => $id]);
    }

    private function stock(): array
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->seed(DemoMedicineSeeder::class);
        $this->seed(DemoInventorySeeder::class);

        return [
            $customer,
            InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->sole(),
            InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Suspension'))->sole(),
        ];
    }

    public function test_matching_tabs_require_explicit_confirmation_of_the_latest_active_reservation(): void
    {
        [$customer, $item] = $this->stock();
        $this->actingAs($customer, 'web');
        $body = $this->payload($item, 1) + ['confirmed_duplicate_of' => null];
        $first = $this->postJson(self::ENDPOINT, $body)->assertCreated()->json('data.id');
        $this->postJson(self::ENDPOINT, $body)->assertOk()->assertJsonPath('data.id', $first);
        $body['idempotency_key'] = 'second-tab';
        $this->postJson(self::ENDPOINT, $body)->assertConflict()
            ->assertJsonPath('code', 'duplicate_reservation')->assertJsonPath('reservation_id', $first);
        $this->assertDatabaseCount('reservations', 1);
        $this->assertSame(1, (int) $item->batches()->sum('quantity_held'));
        $body['confirmed_duplicate_of'] = $first;
        $second = $this->postJson(self::ENDPOINT, $body)->assertCreated()->json('data.id');
        $this->assertNotSame($first, $second);
        $this->postJson(self::ENDPOINT, $body)->assertOk()->assertJsonPath('data.id', $second);
        $body['idempotency_key'] = 'third-tab';
        $this->postJson(self::ENDPOINT, $body)->assertConflict()->assertJsonPath('reservation_id', $second);
        $body['items'][0]['quantity'] = 2;
        $body['confirmed_duplicate_of'] = null;
        $this->postJson(self::ENDPOINT, $body)->assertCreated();
        $this->assertSame(4, (int) $item->batches()->sum('quantity_held'));
    }

    public function test_cancelled_match_needs_a_fresh_submission_and_retries_keep_the_original_result(): void
    {
        [$customer, $item] = $this->stock();
        $this->actingAs($customer, 'web');
        $body = $this->payload($item, 1) + ['confirmed_duplicate_of' => null];
        $first = $this->postJson(self::ENDPOINT, $body)->assertCreated()->json('data.id');
        $this->postJson(self::ENDPOINT.'/'.$first.'/cancel', ['reason' => 'ordered_by_mistake'])->assertOk();
        $this->postJson(self::ENDPOINT, $body)->assertOk()->assertJsonPath('data.id', $first);
        $body['idempotency_key'] = 'old-tab';
        $body['confirmed_duplicate_of'] = $first;
        $this->postJson(self::ENDPOINT, $body)->assertConflict()->assertJsonPath('code', 'reservation_match_changed');
        $this->assertDatabaseCount('reservations', 1);
        $this->assertSame(0, (int) $item->batches()->sum('quantity_held'));
        $body['confirmed_duplicate_of'] = null;
        $this->postJson(self::ENDPOINT, $body)->assertCreated();
        $this->assertSame(1, (int) $item->batches()->sum('quantity_held'));
    }

    public function test_reordered_items_match_but_expired_confirmation_cannot_hold_more_stock(): void
    {
        [$customer, $item, $liquid] = $this->stock();
        $this->actingAs($customer, 'web');
        $body = $this->payload($item, 1) + ['confirmed_duplicate_of' => null];
        $body['items'][] = ['inventory_item_id' => $liquid->id, 'quantity' => 2];
        $first = $this->postJson(self::ENDPOINT, $body)->assertCreated()->json('data.id');
        $body['items'] = array_reverse($body['items']);
        $body['idempotency_key'] = 'reordered';
        $this->postJson(self::ENDPOINT, $body)->assertConflict()->assertJsonPath('reservation_id', $first);
        $this->travelTo(Reservation::findOrFail($first)->response_deadline);
        $body['confirmed_duplicate_of'] = $first;
        $this->postJson(self::ENDPOINT, $body)->assertConflict()->assertJsonPath('code', 'reservation_match_changed');
        $this->assertDatabaseCount('reservations', 1);
    }

    private function payload(InventoryItem $item, int $quantity): array
    {
        return [
            'pharmacy_id' => $item->pharmacy_id,
            'idempotency_key' => 'request-one',
            'items' => [['inventory_item_id' => $item->id, 'quantity' => $quantity]],
        ];
    }
}
