<?php

namespace Tests\Feature;

use App\Actions\Reservation\CreateReservationAction;
use App\Actions\Reservation\IssuePickupCodeAction;
use App\Actions\Reservation\ReviewReservationAction;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\InventoryItem;
use App\Models\Prescription;
use App\Models\Reservation;
use App\Models\User;
use Brick\Math\BigDecimal;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CompleteReservationTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $customer;

    private User $owner;

    private InventoryItem $item;

    private Reservation $reservation;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $this->item = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->sole();
        $this->owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->owner->pharmacies()->attach($this->item->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $pending = app(CreateReservationAction::class)->execute($this->customer, [
            'pharmacy_id' => $this->item->pharmacy_id,
            'idempotency_key' => 'collection',
            'items' => [['inventory_item_id' => $this->item->id, 'quantity' => 50]],
        ]);
        $this->reservation = app(ReviewReservationAction::class)->execute($pending, $this->owner, ReservationStatus::Confirmed, null);
    }

    public function test_prescription_pickup_requires_originals_after_owner_review(): void
    {
        $disk = Storage::fake('prescriptions');
        $disk->put('rx.png', 'fictional prescription');
        $disk->put('picker.png', 'fictional ID');
        $this->item->medicine->update(['dispensing_class' => 'prescription']);
        $documents = Prescription::create([
            'user_id' => $this->customer->id, 'status' => 'uploaded',
            'image_path' => 'rx.png', 'picker_id_path' => 'picker.png', 'delete_after' => now()->addDay(),
        ]);
        $pending = app(CreateReservationAction::class)->execute($this->customer, [
            'pharmacy_id' => $this->item->pharmacy_id, 'prescription_id' => $documents->id,
            'idempotency_key' => 'rx-review', 'items' => [['inventory_item_id' => $this->item->id, 'quantity' => 1]],
        ]);
        $this->reservation = app(ReviewReservationAction::class)->execute($pending, $this->owner, ReservationStatus::Confirmed, null);
        $code = $this->actingAs($this->customer, 'web')->postJson($this->issueUrl())->assertCreated()->json('data.pickup_code');
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web')->get('/api/v1/reservations/'.$pending->id.'/prescription/image')->assertOk();
        $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertUnprocessable();
        $this->postJson($this->completeUrl(), ['pickup_code' => $code, 'originals_verified' => true])
            ->assertOk()->assertJsonPath('data.status', 'completed');
    }

    public function test_inactive_customer_cannot_collect_with_previous_code(): void
    {
        $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer);
        $this->customer->forceFill(['is_active' => false])->save();
        $this->actingAs($this->owner, 'web')->postJson($this->completeUrl(), ['pickup_code' => $code])->assertConflict();
        $this->assertSame(ReservationStatus::Confirmed, $this->reservation->fresh()->status);
    }

    public function test_suspended_pharmacy_cannot_issue_or_redeem_codes(): void
    {
        $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer);
        $this->item->pharmacy->forceFill(['status' => 'suspended'])->save();
        $this->actingAs($this->customer, 'web')->postJson($this->issueUrl())->assertConflict();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web')->postJson($this->completeUrl(), ['pickup_code' => $code])->assertConflict();
        $this->assertSame(ReservationStatus::Confirmed, $this->reservation->fresh()->status);
    }

    public function test_refund_blocks_even_a_previously_issued_code_without_dispensing_stock(): void
    {
        $this->reservation->forceFill(['pickup_payment_method' => 'card'])->save();
        $payment = $this->reservation->sandboxPayment()->create([
            'checkout_key' => '1244ff2e-cc17-4c02-ada8-182a0317cbaa', 'stripe_session_id' => 'cs_test_refund',
            'stripe_payment_intent_id' => 'pi_refunded', 'paid_at' => now(), 'expires_at' => now()->addHour(),
            'usd_cents' => 592,
        ]);
        $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer);
        foreach (['pending', 'requires_action', 'partial', 'succeeded'] as $status) {
            $payment->forceFill(['expiry_refund_status' => $status])->save();
            $this->actingAs($this->customer, 'web')->postJson($this->issueUrl())->assertConflict();
            $this->getJson('/api/v1/reservations/'.$this->reservation->id)
                ->assertOk()->assertJsonPath('data.pickup_code_state', 'refund_blocked');
            $this->app['auth']->forgetGuards();
            $this->actingAs($this->owner, 'web')->postJson($this->completeUrl(), ['pickup_code' => $code])->assertConflict();
            $this->app['auth']->forgetGuards();
        }
        $this->assertSame(72, (int) $this->item->batches()->sum('quantity_on_hand'));
        $this->assertSame(50, (int) $this->item->batches()->sum('quantity_held'));
        $this->assertDatabaseMissing('inventory_movements', ['type' => 'dispense']);
    }

    public function test_customer_can_reveal_the_same_code_and_owner_records_one_dispense_per_batch(): void
    {
        $code = $this->actingAs($this->customer, 'web')->postJson($this->issueUrl())->assertCreated()->json('data.pickup_code');
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $code);
        $this->assertNotSame($code, $this->reservation->fresh()->pickup_code_hash);
        $this->postJson($this->issueUrl())->assertCreated()->assertJsonPath('data.pickup_code', $code);
        $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web');
        $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertOk()
            ->assertJsonPath('data.status', 'completed')->assertJsonPath('data.held_quantity', 0)
            ->assertJsonPath('data.items.0.allocations.0.status', 'fulfilled')
            ->assertJsonPath('data.items.0.allocations.1.status', 'fulfilled')
            ->assertJsonCount(3, 'data.status_history')
            ->assertJsonPath('data.status_history.0.state', 'pending')
            ->assertJsonPath('data.status_history.1.state', 'confirmed')
            ->assertJsonPath('data.status_history.2.state', 'completed')
            ->assertJsonMissingPath('data.pickup_code_hash');
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->admin, 'web')->getJson('/api/v1/admin/pharmacy-sites')->assertOk()
            ->assertJsonPath('data.0.completed_reservations', 1)->assertJsonMissingPath('data.0.sales_by_currency');
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web');
        $this->assertSame(22, (int) $this->item->batches()->sum('quantity_on_hand'));
        $this->assertSame(0, (int) $this->item->batches()->sum('quantity_held'));
        $this->assertNull($this->reservation->fresh()->pickup_code_hash);
        $this->assertNull($this->reservation->fresh()->pickup_code_secret);
        $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertConflict();

        $moves = DB::table('inventory_movements')->where('reservation_id', $this->reservation->id)->orderBy('quantity')->get();
        $this->assertSame([-48, -2], $moves->pluck('quantity')->all());
        $this->assertSame(['dispense', 'dispense'], $moves->pluck('type')->all());
        $this->assertSame([$this->owner->id, $this->owner->id], $moves->pluck('created_by')->all());
        $this->assertDatabaseHas('audit_logs', ['action' => 'reservation.completed', 'actor_id' => $this->owner->id, 'subject_id' => $this->reservation->id]);
    }

    public function test_legacy_hash_gets_one_new_stable_code(): void
    {
        $this->reservation->forceFill([
            'pickup_code_hash' => $this->reservation->hashPickupCode('000123'),
            'pickup_attempts' => 1,
        ])->save();

        $this->actingAs($this->customer, 'web');
        $code = $this->postJson($this->issueUrl())->assertCreated()->json('data.pickup_code');
        $this->assertNotSame('000123', $code);
        $this->postJson($this->issueUrl())->assertCreated()->assertJsonPath('data.pickup_code', $code);

        $reservation = $this->reservation->fresh();
        $this->assertSame(1, $reservation->pickup_attempts);
        $this->assertSame($code, $reservation->pickup_code_secret);
        $this->assertNotSame($code, $reservation->getRawOriginal('pickup_code_secret'));
    }

    public function test_existing_prescription_only_reservation_accepts_its_customers_documents(): void
    {
        $disk = Storage::fake('prescriptions');
        $disk->put('rx.png', 'fictional prescription');
        $disk->put('picker.png', 'fictional ID');
        $this->item->medicine->update(['dispensing_class' => 'prescription']);
        $this->reservation->forceFill(['pickup_documents_required' => null])->save();
        $documents = Prescription::create([
            'user_id' => $this->customer->id, 'status' => 'uploaded',
            'image_path' => 'rx.png', 'picker_id_path' => 'picker.png', 'delete_after' => now()->addDay(),
        ]);
        $base = '/api/v1/reservations/'.$this->reservation->id;
        $payload = ['prescription_id' => $documents->id];

        $this->actingAs($this->owner, 'web')->postJson($base.'/pickup-documents', $payload)->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->customer, 'web')->getJson($base)->assertOk()
            ->assertJsonPath('data.pickup_documents_required', true)->assertJsonPath('data.pickup_documents_uploaded', false);
        $this->postJson($base.'/pickup-documents', $payload)->assertOk()
            ->assertJsonPath('data.pickup_documents_uploaded', true)
            ->assertJsonPath('data.pickup_document_urls.prescription', $base.'/documents/prescription')
            ->assertJsonPath('data.pickup_document_urls.identity', $base.'/documents/identity');
        $this->get($base.'/prescription/picker-id')->assertNotFound();
        $rx = $this->get($base.'/documents/prescription')->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertSame('fictional prescription', $rx->streamedContent());
        $identity = $this->get($base.'/documents/identity')->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertSame('fictional ID', $identity->streamedContent());
        $this->assertStringContainsString('no-store', $identity->headers->get('Cache-Control'));

        $this->app['auth']->forgetGuards();
        $this->actingAs(User::factory()->create(), 'web')->get($base.'/documents/identity')->assertNotFound();

        $this->app['auth']->forgetGuards();
        $this->actingAs($this->admin, 'web')->get($base.'/prescription/picker-id')->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web')->get($base.'/prescription/picker-id')->assertOk();

        $this->travelTo($this->reservation->pickup_deadline);
        $this->get($base.'/prescription/picker-id')->assertNotFound();
        $this->get($base.'/prescription/image')->assertNotFound();
        $this->getJson('/api/v1/pharmacy-operations/reservations/'.$this->reservation->id)->assertOk()
            ->assertJsonPath('data.picker_id_image_url', null)
            ->assertJsonPath('data.prescription_image_url', null);
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->customer, 'web')->get($base.'/documents/identity')->assertNotFound();
        $this->getJson($base)->assertOk()->assertJsonPath('data.pickup_document_urls', null);
        $this->postJson($base.'/pickup-documents', $payload)->assertConflict();
    }

    public function test_private_images_require_current_ownership_of_an_active_pharmacy(): void
    {
        $disk = Storage::fake('prescriptions');
        $disk->put('rx.png', 'fictional prescription');
        $disk->put('picker.png', 'fictional ID');
        $documents = Prescription::create([
            'user_id' => $this->customer->id, 'status' => 'uploaded',
            'image_path' => 'rx.png', 'picker_id_path' => 'picker.png', 'delete_after' => now()->addDay(),
        ]);
        $this->reservation->forceFill(['pickup_documents_required' => true, 'prescription_id' => $documents->id])->save();
        $pharmacy = $this->reservation->pharmacy;
        $base = '/api/v1/reservations/'.$this->reservation->id.'/prescription/';
        $this->getJson($base.'picker-id')->assertUnauthorized();

        $this->admin->pharmacies()->attach($pharmacy->id, ['role' => 'owner', 'is_active' => true]);
        $this->actingAs($this->admin, 'web')->getJson($base.'picker-id')->assertNotFound();
        $this->app['auth']->forgetGuards();

        $this->actingAs($this->owner, 'web');
        $this->get($base.'picker-id')->assertOk()->assertHeader('Cross-Origin-Resource-Policy', 'same-origin')
            ->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('Referrer-Policy', 'no-referrer');
        $this->owner->pharmacies()->updateExistingPivot($pharmacy->id, ['is_active' => false]);
        $this->getJson($base.'picker-id')->assertNotFound();
        $this->owner->pharmacies()->updateExistingPivot($pharmacy->id, ['is_active' => true]);
        $pharmacy->forceFill(['status' => 'suspended'])->save();
        $this->getJson($base.'picker-id')->assertNotFound();
        $this->getJson($base.'image')->assertNotFound();
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'prescription.picker_id_viewed')->count());
        $this->assertDatabaseMissing('audit_logs', ['action' => 'prescription.image_viewed']);
    }

    public function test_pickup_uses_replacement_stock_when_a_held_batch_is_quarantined_after_confirmation(): void
    {
        $blocked = $this->item->batches()->where('batch_no', 'DEMO-PAR-01')->sole();
        $replacement = $this->item->batches()->where('batch_no', 'DEMO-PAR-02')->sole();
        $blocked->update(['status' => 'quarantined']);
        $replacement->update(['quantity_on_hand' => 50]);
        $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer);
        $this->actingAs($this->owner, 'web')->postJson($this->completeUrl(), ['pickup_code' => $code])->assertOk();

        $this->assertSame(48, $blocked->fresh()->quantity_on_hand);
        $this->assertSame(0, $blocked->fresh()->quantity_held);
        $this->assertSame(0, $replacement->fresh()->quantity_on_hand);
        $this->assertSame(0, $replacement->fresh()->quantity_held);
        $this->assertSame(50, (int) $this->reservation->allocations()->where('status', 'fulfilled')->sum('batch_allocations.quantity'));
        $this->assertSame(48, (int) $this->reservation->allocations()->where('status', 'released')->sum('batch_allocations.quantity'));
        $this->assertDatabaseMissing('inventory_movements', ['batch_id' => $blocked->id, 'type' => 'dispense']);
        $this->assertDatabaseHas('inventory_movements', ['batch_id' => $replacement->id, 'type' => 'dispense', 'quantity' => -50]);
    }

    public function test_owner_profit_uses_the_cost_of_each_fulfilled_batch(): void
    {
        $this->item->batches()->where('batch_no', 'DEMO-PAR-01')->sole()->update([
            'purchase_unit_cost' => '10.125', 'purchase_currency' => 'JOD',
        ]);
        $this->item->batches()->where('batch_no', 'DEMO-PAR-02')->sole()->update([
            'purchase_unit_cost' => '11.000', 'purchase_currency' => 'JOD',
        ]);
        $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer);
        $this->actingAs($this->owner, 'web')->postJson($this->completeUrl(), ['pickup_code' => $code])->assertOk();
        $completed = $this->reservation->fresh();
        $this->assertSame('508.000', $completed->cost_of_goods);
        $expected = (string) BigDecimal::of($completed->subtotal)->minus($completed->cost_of_goods)->toScale(3);
        $this->assertTrue(BigDecimal::of($expected)->isNegative());
        $path = '/api/v1/pharmacy-operations/overview?pharmacy_id='.$this->item->pharmacy_id;
        $this->getJson($path)->assertOk()->assertJsonPath('trend.6.gross_profit', $expected)
            ->assertJsonPath('trend.6.excluded_from_profit', 0);
    }

    public function test_other_users_cannot_request_the_pickup_code(): void
    {
        $this->postJson($this->issueUrl())->assertUnauthorized();
        $this->actingAs(User::factory()->create(), 'web')->postJson($this->issueUrl())->assertNotFound();
    }

    public function test_locked_pickup_does_not_reveal_or_replace_the_code(): void
    {
        $url = '/api/v1/reservations/'.$this->reservation->id;
        $this->actingAs($this->customer, 'web')->postJson($url.'/pickup-code')->assertCreated();
        $hash = $this->reservation->refresh()->pickup_code_hash;
        $this->reservation->forceFill(['pickup_attempts' => 5])->save();

        $this->postJson($url.'/pickup-code')->assertConflict()->assertJsonMissingPath('data.pickup_code');
        $this->getJson($url)->assertOk()->assertJsonPath('data.pickup_code_state', 'locked');
        $this->assertSame($hash, $this->reservation->refresh()->pickup_code_hash);
        $this->assertSame(5, $this->reservation->pickup_attempts);
    }

    public function test_busy_owner_can_complete_distinct_pickups_without_spending_the_failure_budget(): void
    {
        $this->actingAs($this->owner, 'web');
        $this->reservation->forceFill(['pickup_code_hash' => $this->reservation->hashPickupCode('000123')])->save();
        $this->postJson($this->completeUrl(), ['pickup_code' => '000123'])->assertOk();
        for ($i = 0; $i < 11; $i++) {
            $pending = app(CreateReservationAction::class)->execute($this->customer, [
                'pharmacy_id' => $this->item->pharmacy_id,
                'idempotency_key' => 'busy-'.$i,
                'items' => [['inventory_item_id' => $this->item->id, 'quantity' => 1]],
            ]);
            $this->reservation = app(ReviewReservationAction::class)->execute($pending, $this->owner, ReservationStatus::Confirmed, null);
            $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer, true);
            $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertOk();
        }

        $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertConflict();
        $this->assertSame(11, (int) $this->item->batches()->sum('quantity_on_hand'));
        $this->assertSame(0, (int) $this->item->batches()->sum('quantity_held'));
    }

    public function test_owner_failures_survive_success_and_expire_after_one_minute(): void
    {
        $this->actingAs($this->owner, 'web');
        $this->reservation->forceFill(['pickup_code_hash' => $this->reservation->hashPickupCode('000123')])->save();
        for ($i = 0; $i < 9; $i++) {
            $this->postJson($this->completeUrl(), ['pickup_code' => 'bad'])->assertUnprocessable();
        }
        $this->postJson($this->completeUrl(), ['pickup_code' => '000123'])->assertOk();
        $this->reservation = app(ReviewReservationAction::class)->execute(
            $this->newPendingPickup('next'), $this->owner, ReservationStatus::Confirmed, null
        );
        $this->reservation->forceFill(['pickup_code_hash' => $this->reservation->hashPickupCode('000234')])->save();
        $this->postJson($this->completeUrl(), ['pickup_code' => '000235'])->assertConflict();
        $this->postJson($this->completeUrl(), ['pickup_code' => '000234'])->assertTooManyRequests()->assertHeader('Retry-After');
        $this->assertSame(1, $this->reservation->fresh()->pickup_attempts);

        $this->travel(61)->seconds();
        $this->postJson($this->completeUrl(), ['pickup_code' => '000234'])->assertOk();
    }


    public function test_completion_limits_are_isolated_per_owner_and_require_authentication(): void
    {
        $this->reservation->forceFill(['pickup_code_hash' => $this->reservation->hashPickupCode('000123')])->save();
        $payload = ['pickup_code' => '000123'];
        $this->postJson($this->completeUrl(), $payload)->assertUnauthorized();
        $this->actingAs($this->customer, 'web')->postJson($this->completeUrl(), $payload)->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web');
        for ($i = 0; $i < 10; $i++) {
            $this->postJson($this->completeUrl(), [])->assertUnprocessable();
        }
        $this->postJson($this->completeUrl(), $payload)->assertTooManyRequests();

        $other = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $other->pharmacies()->attach($this->item->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web')->postJson($this->completeUrl(), $payload)->assertOk();
    }


    public function test_attempt_limit_and_pickup_deadline_prevent_dispense(): void
    {
        $this->reservation->forceFill(['pickup_code_hash' => $this->reservation->hashPickupCode('000123')])->save();
        $this->actingAs($this->owner, 'web');
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson($this->completeUrl(), ['pickup_code' => '000124'])->assertConflict();
        }
        $this->postJson($this->completeUrl(), ['pickup_code' => '000123'])->assertTooManyRequests();
        $this->assertSame(5, $this->reservation->fresh()->pickup_attempts);
        $this->getJson('/api/v1/pharmacy-operations/reservations/'.$this->reservation->id)
            ->assertOk()->assertJsonPath('data.pickup_code_locked', true)
            ->assertJsonMissingPath('data.pickup_code_secret')->assertJsonMissingPath('data.pickup_code_hash');

        $this->travelTo($this->reservation->pickup_deadline);
        $this->postJson($this->completeUrl(), ['pickup_code' => '000123'])->assertConflict();
        $this->assertSame(72, (int) $this->item->batches()->sum('quantity_on_hand'));
        $this->assertSame(50, (int) $this->item->batches()->sum('quantity_held'));
        $this->assertDatabaseMissing('inventory_movements', ['type' => 'dispense']);
    }

    public function test_owner_cancels_pending_and_confirmed_reservations_and_releases_only_their_holds(): void
    {
        $pending = app(CreateReservationAction::class)->execute($this->customer, [
            'pharmacy_id' => $this->item->pharmacy_id,
            'idempotency_key' => 'cancel-pending',
            'items' => [['inventory_item_id' => $this->item->id, 'quantity' => 5]],
        ]);
        $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer);
        $this->actingAs($this->owner, 'web');

        foreach ([[$pending, 50], [$this->reservation, 0]] as [$reservation, $remaining]) {
            $url = '/api/v1/pharmacy-operations/reservations/'.$reservation->id.'/cancel';
            $this->postJson($url)->assertOk()
                ->assertJsonPath('data.status', 'cancelled')
                ->assertJsonPath('data.held_quantity', 0)
                ->assertJsonPath('data.items.0.allocations.0.status', 'released');
            $this->assertSame(['cancelled'], $reservation->allocations()->pluck('release_reason')->unique()->values()->all());
            $this->assertSame($remaining, (int) $this->item->batches()->sum('quantity_held'));
            $this->assertSame(72, (int) $this->item->batches()->sum('quantity_on_hand'));
            $this->assertDatabaseHas('audit_logs', [
                'action' => 'reservation.cancelled', 'actor_id' => $this->owner->id, 'subject_id' => $reservation->id,
            ]);
            $this->postJson($url)->assertConflict();
        }

        $this->assertNull($this->reservation->fresh()->pickup_code_hash);
        $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertConflict();
        $this->assertDatabaseCount('inventory_movements', 4);
        $this->getJson('/api/v1/pharmacy-operations/reservations?status=cancelled&pharmacy_id='.$this->item->pharmacy_id)->assertOk()->assertJsonPath('meta.total', 2);
    }

    public function test_guests_and_non_members_cannot_cancel_reservations(): void
    {
        $url = '/api/v1/pharmacy-operations/reservations/'.$this->reservation->id.'/cancel';
        $this->postJson($url)->assertUnauthorized();
        $this->actingAs($this->customer, 'web')->postJson($url)->assertForbidden();
        $this->assertSame(ReservationStatus::Confirmed, $this->reservation->fresh()->status);
        $this->assertSame(50, (int) $this->item->batches()->sum('quantity_held'));
    }

    public function test_customer_can_cancel_pending_and_confirmed_only_once_and_release_their_holds(): void
    {
        $pending = $this->newPendingPickup('customer-cancel-pending');
        $code = app(IssuePickupCodeAction::class)->execute($this->reservation, $this->customer);
        $this->actingAs($this->customer, 'web');

        $base = '/api/v1/reservations/';
        $this->postJson($base.$pending->id.'/cancel')->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson($base.$pending->id.'/cancel', ['reason' => 'invented'])->assertUnprocessable();
        $this->assertSame(55, (int) $this->item->batches()->sum('quantity_held'));

        foreach ([[$pending, 50], [$this->reservation, 0]] as [$reservation, $held]) {
            $url = $base.$reservation->id.'/cancel';
            $this->postJson($url, ['reason' => 'unable_to_pick_up'])->assertOk()
                ->assertJsonPath('data.status', 'cancelled');
            $this->postJson($url, ['reason' => 'other'])->assertConflict();
            $this->assertSame($held, (int) $this->item->batches()->sum('quantity_held'));
            $this->assertSame(['cancelled'], $reservation->allocations()->pluck('release_reason')->unique()->values()->all());
            $this->assertDatabaseHas('audit_logs', [
                'actor_id' => $this->customer->id, 'action' => 'reservation.cancelled', 'subject_id' => $reservation->id,
            ]);
        }
        $this->assertSame(72, (int) $this->item->batches()->sum('quantity_on_hand'));
        $this->assertNull($this->reservation->fresh()->pickup_code_hash);
        $this->assertNull($this->reservation->fresh()->pickup_code_secret);
        $this->postJson($this->issueUrl())->assertConflict();
        $this->getJson($base.'?status=past')->assertOk()
            ->assertJsonPath('data.0.customer_cancellation_reason', 'Unable to pick up')
            ->assertJsonPath('data.0.customer_cancellation', null);
        $this->assertSame(2, DB::table('audit_logs')->where('action', 'reservation.cancelled')->count());

        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web')->getJson('/api/v1/pharmacy-operations/reservations/'.$this->reservation->id)
            ->assertOk()->assertJsonPath('data.customer_cancellation_reason', 'Unable to pick up');
        $this->postJson($this->completeUrl(), ['pickup_code' => $code])->assertConflict();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->admin, 'web')->getJson('/api/v1/admin/activity-log?action=reservation.cancelled')
            ->assertOk()->assertJsonPath('data.0.customer_cancellation_reason', 'Unable to pick up');
    }

    public function test_customer_cancellation_rejects_other_users_closed_pickups_and_passed_deadlines(): void
    {
        $body = ['reason' => 'found_elsewhere'];
        $confirmedUrl = '/api/v1/reservations/'.$this->reservation->id.'/cancel';
        $this->postJson($confirmedUrl, $body)->assertUnauthorized();
        $this->actingAs($this->owner, 'web')->postJson($confirmedUrl, $body)->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->admin, 'web')->postJson($confirmedUrl, $body)->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->customer, 'web');

        $pending = $this->newPendingPickup('customer-cancel-deadline');
        $this->travelTo($pending->response_deadline);
        $this->postJson('/api/v1/reservations/'.$pending->id.'/cancel', $body)->assertConflict();
        $this->assertSame(ReservationStatus::Pending, $pending->fresh()->status);

        $this->travelTo($this->reservation->pickup_deadline);
        $this->postJson($confirmedUrl, $body)->assertConflict();
        $this->assertSame(ReservationStatus::Confirmed, $this->reservation->fresh()->status);
        foreach ([ReservationStatus::Completed, ReservationStatus::Rejected, ReservationStatus::Expired] as $closed) {
            $this->reservation->forceFill(['status' => $closed])->save();
            $this->postJson($confirmedUrl, $body)->assertConflict();
        }
        $this->assertSame(55, (int) $this->item->batches()->sum('quantity_held'));
        $this->assertDatabaseMissing('audit_logs', ['action' => 'reservation.cancelled']);
    }

    public function test_pickup_code_requests_do_not_consume_customer_cancellation_attempts(): void
    {
        $this->actingAs($this->customer, 'web');
        for ($request = 0; $request < 10; $request++) {
            $this->postJson($this->issueUrl())->assertCreated();
        }
        $this->postJson($this->issueUrl())->assertTooManyRequests();

        $url = '/api/v1/reservations/'.$this->reservation->id.'/cancel';
        $this->postJson($url, ['reason' => 'other'])->assertOk()->assertJsonPath('data.status', 'cancelled');
    }

    private function newPendingPickup(string $key): Reservation
    {
        return app(CreateReservationAction::class)->execute($this->customer, [
            'pharmacy_id' => $this->item->pharmacy_id,
            'idempotency_key' => $key,
            'items' => [['inventory_item_id' => $this->item->id, 'quantity' => 5]],
        ]);
    }

    private function issueUrl(): string
    {
        return '/api/v1/reservations/'.$this->reservation->id.'/pickup-code';
    }

    private function completeUrl(): string
    {
        return '/api/v1/pharmacy-operations/reservations/'.$this->reservation->id.'/complete';
    }
}
