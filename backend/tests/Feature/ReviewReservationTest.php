<?php

namespace Tests\Feature;

use App\Actions\Reservation\CreateReservationAction;
use App\Enums\InventoryBatchStatus;
use App\Enums\PlatformRole;
use App\Models\InventoryItem;
use App\Models\Reservation;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ReviewReservationTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $customer;

    private InventoryItem $stock;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(now()->startOfSecond());
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $this->stock = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->sole();
        $this->owner->pharmacies()->attach($this->stock->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
    }

    public function test_disabled_customer_blocks_confirmation_but_not_rejection(): void
    {
        $reservation = $this->reserve(1, 'disabled');
        $this->customer->forceFill(['is_active' => false])->save();
        $this->actingAs($this->owner, 'web')->patchJson($this->endpoint($reservation), ['status' => 'confirmed'])->assertConflict();
        $this->patchJson($this->endpoint($reservation), ['status' => 'rejected', 'decline_reason_code' => 'other'])->assertOk();
    }

    public function test_confirmation_keeps_stock_held_until_pickup_deadline_then_expires(): void
    {
        $reservation = $this->reserve(50, 'confirm');
        $this->actingAs($this->owner, 'web');
        $this->travel(5)->minutes();
        $pickup = now()->addHours(3);

        $this->patchJson($this->endpoint($reservation), ['status' => 'confirmed'])->assertOk()
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonPath('data.status_changed_at', now()->toISOString())
            ->assertJsonPath('data.pickup_deadline', $pickup->toISOString())
            ->assertJsonPath('data.held_quantity', 50);
        $this->assertSame($this->owner->id, $reservation->fresh()->handled_by);
        $this->assertSame(50, (int) $this->stock->batches()->sum('quantity_held'));
        $this->assertDatabaseHas('audit_logs', [
            'subject_id' => $reservation->id, 'actor_id' => $this->owner->id, 'action' => 'reservation.confirmed',
        ]);

        $this->patchJson($this->endpoint($reservation), ['status' => 'rejected', 'decline_reason_code' => 'other'])->assertConflict();
        $this->travelTo($pickup->copy()->subSecond());
        $this->artisan('reservations:expire')->expectsOutput('Expired 0 reservation(s).')->assertSuccessful();
        $this->travelTo($pickup);
        $this->artisan('reservations:expire')->expectsOutput('Expired 1 reservation(s).')->assertSuccessful();
        $this->getJson($this->endpoint($reservation))->assertOk()
            ->assertJsonPath('data.status', 'expired')
            ->assertJsonPath('data.held_quantity', 0);
        $this->assertSame(0, (int) $this->stock->batches()->sum('quantity_held'));
        $this->assertSame(['pickup_deadline'], $reservation->allocations()->pluck('release_reason')->unique()->values()->all());
    }

    public function test_rejection_releases_only_the_reservations_own_holds_and_records_the_reason(): void
    {
        $rejected = $this->reserve(50, 'reject');
        $other = $this->reserve(5, 'other');
        $this->actingAs($this->owner, 'web');

        $this->patchJson($this->endpoint($rejected), ['status' => 'rejected'])
            ->assertUnprocessable()->assertJsonValidationErrors('decline_reason_code');
        $this->patchJson($this->endpoint($rejected), ['status' => 'rejected', 'decline_reason_code' => 'arbitrary private text'])
            ->assertUnprocessable()->assertJsonValidationErrors('decline_reason_code');
        $this->assertSame(55, (int) $this->stock->batches()->sum('quantity_held'));

        $this->patchJson($this->endpoint($rejected), [
            'status' => 'rejected',
            'decline_reason_code' => 'insufficient_stock',
            'internal_decline_note' => 'Private shift note',
        ])
            ->assertOk()->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.decline_reason', 'Insufficient stock')
            ->assertJsonPath('data.rejection_reason', 'Private shift note')
            ->assertJsonPath('data.held_quantity', 0)
            ->assertJsonPath('data.pickup_deadline', null);
        $this->assertSame(['rejected'], $rejected->allocations()->pluck('release_reason')->unique()->values()->all());
        $this->assertSame(2, $rejected->allocations()->whereNotNull('released_at')->count());
        $this->assertSame($this->owner->id, $rejected->fresh()->handled_by);
        $this->assertSame(5, (int) $this->stock->batches()->sum('quantity_held'));
        $this->assertSame(72, (int) $this->stock->batches()->sum('quantity_on_hand'));
        $this->assertDatabaseCount('inventory_movements', 4);
        $this->getJson($this->endpoint($other))->assertOk()->assertJsonPath('data.held_quantity', 5);
        $this->getJson('/api/v1/medicines/search?search=Demo+Paracetamol+Tablets')
            ->assertOk()->assertJsonPath('data.0.available_quantity', 67);

        $this->patchJson($this->endpoint($rejected), ['status' => 'rejected', 'decline_reason_code' => 'other'])->assertConflict();
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'reservation.rejected')
            ->where('actor_id', $this->owner->id)->where('subject_id', $rejected->id)->count());

        $this->app['auth']->forgetGuards();
        $admin = User::where('platform_role', PlatformRole::Admin)->sole();
        $this->actingAs($admin, 'web')->getJson('/api/v1/admin/reservations/'.$rejected->id)->assertOk()
            ->assertJsonPath('data.rejection_reason', 'Private shift note');
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->customer, 'web')->getJson('/api/v1/reservations/'.$rejected->id)->assertOk()
            ->assertJsonPath('data.decline_message', 'Insufficient stock')
            ->assertJsonMissingPath('data.rejection_reason')
            ->assertDontSee('Private shift note');
        $this->getJson('/api/v1/reservations?status=past')->assertOk()
            ->assertJsonPath('data.0.decline_message', 'Insufficient stock')
            ->assertJsonMissingPath('data.0.rejection_reason')
            ->assertDontSee('Private shift note');
        $this->getJson($this->endpoint($rejected))->assertForbidden();
    }

    public function test_confirmation_replaces_a_quarantined_batch_when_stock_is_available(): void
    {
        $reservation = $this->reserve(5, 'replace');
        $original = $reservation->allocations()->sole();
        $original->batch->update(['status' => InventoryBatchStatus::Quarantined]);
        $this->actingAs($this->owner, 'web');

        $this->patchJson($this->endpoint($reservation), ['status' => 'confirmed'])->assertOk()
            ->assertJsonPath('data.held_quantity', 5)
            ->assertJsonPath('data.items.0.allocations.0.status', 'released')
            ->assertJsonPath('data.items.0.allocations.1.batch_no', 'DEMO-PAR-02')
            ->assertJsonPath('data.items.0.allocations.1.status', 'held');
        $this->assertSame(0, $original->batch->fresh()->quantity_held);
        $this->assertSame('ineligible_batch', $original->fresh()->release_reason);
    }

    public function test_confirmation_flags_unreplaceable_stock_and_can_be_retried_after_receiving_stock(): void
    {
        $reservation = $this->reserve(50, 'shortage');
        $original = $reservation->allocations()->oldest('batch_allocations.id')->firstOrFail();
        $original->batch->update(['status' => InventoryBatchStatus::Quarantined]);
        $this->actingAs($this->owner, 'web');

        $this->patchJson($this->endpoint($reservation), ['status' => 'confirmed'])->assertConflict();
        $this->getJson($this->endpoint($reservation))->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.attention_reason', 'insufficient_eligible_stock')
            ->assertJsonPath('data.held_quantity', 24);
        $this->assertSame(0, $original->batch->fresh()->quantity_held);

        $list = '/api/v1/pharmacy-operations/reservations?pharmacy_id='.$reservation->pharmacy_id.'&issue=blocked_stock';
        $attention = '/api/v1/pharmacy-operations/attention';
        $this->getJson($list)->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $reservation->id);
        $this->getJson($attention)->assertOk()->assertJsonPath('data.0.blocked_reservations', 1);

        $this->postJson('/api/v1/pharmacy-operations/inventory-items/'.$this->stock->id.'/receipts', [
            'batch_no' => 'DEMO-REPLACEMENT',
            'purchase_unit_cost' => '1.000',
            'expiry_date' => today('Asia/Amman')->addMonth()->toDateString(),
            'quantity' => 30,
        ])->assertCreated();
        $this->patchJson($this->endpoint($reservation), ['status' => 'confirmed'])->assertOk()
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonPath('data.attention_reason', null)
            ->assertJsonPath('data.held_quantity', 50);
        $this->getJson($list)->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson($attention)->assertOk()->assertJsonPath('data.0.blocked_reservations', 0);
    }

    public function test_non_members_cannot_review_reservations(): void
    {
        $endpoint = $this->endpoint($this->reserve(5, 'access'));
        $this->patchJson($endpoint, ['status' => 'confirmed'])->assertUnauthorized();
        $this->actingAs($this->customer, 'web')->patchJson($endpoint, ['status' => 'rejected'])->assertForbidden();
    }

    public function test_review_enforces_valid_decisions_and_the_response_deadline(): void
    {
        $reservation = $this->reserve(5, 'late');
        $endpoint = $this->endpoint($reservation);
        $this->actingAs($this->owner, 'web')->patchJson($endpoint, ['status' => 'completed'])
            ->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->patchJson($endpoint, ['status' => 'confirmed', 'rejection_reason' => 'Unexpected reason'])
            ->assertUnprocessable()->assertJsonValidationErrors('rejection_reason');
        $this->travelTo($reservation->response_deadline);
        $this->patchJson($endpoint, ['status' => 'confirmed'])->assertConflict();
        $this->patchJson($endpoint, ['status' => 'rejected', 'decline_reason_code' => 'other'])->assertConflict();
        $this->assertSame(5, (int) $this->stock->batches()->sum('quantity_held'));
        $this->artisan('reservations:expire')->expectsOutput('Expired 1 reservation(s).')->assertSuccessful();
        $this->assertSame(0, (int) $this->stock->batches()->sum('quantity_held'));
    }

    public function test_older_other_and_unrecognized_declines_use_a_safe_customer_message(): void
    {
        $this->actingAs($this->customer, 'web');
        $message = 'The pharmacy declined this reservation. Contact the pharmacy for details.';

        foreach ([null, 'other', 'old_code'] as $index => $reason) {
            $reservation = Reservation::create([
                'user_id' => $this->customer->id,
                'pharmacy_id' => $this->stock->pharmacy_id,
                'status' => 'rejected',
                'code' => 'LEGACYRX0'.$index,
                'idempotency_key' => 'legacy-refusal-'.$index,
                'status_changed_at' => now(),
            ]);
            $reservation->forceFill([
                'decline_reason_code' => $reason,
                'rejection_reason' => 'Private old pharmacy text',
            ])->save();

            $this->getJson('/api/v1/reservations/'.$reservation->id)->assertOk()
                ->assertJsonPath('data.decline_message', $message)
                ->assertDontSee('Private old pharmacy text');
        }

        $this->getJson('/api/v1/reservations?status=past')->assertOk()
            ->assertJsonCount(3, 'data')->assertJsonPath('data.0.decline_message', $message)
            ->assertDontSee('Private old pharmacy text');
    }

    public function test_customer_history_shows_items_and_issues_a_code_only_after_pharmacy_confirmation(): void
    {
        $past = $this->reserve(1, 'history-past');
        $current = $this->reserve(2, 'history-pickup');
        $detail = '/api/v1/reservations/'.$current->id;

        $this->actingAs($this->owner, 'web')
            ->patchJson($this->endpoint($past), ['status' => 'rejected', 'decline_reason_code' => 'other'])->assertOk();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->customer, 'web')
            ->getJson('/api/v1/reservations?status=all')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $current->id)
            ->assertJsonPath('data.0.status', 'pending')
            ->assertJsonPath('data.0.items.0.quantity', 2)
            ->assertJsonPath('data.1.status', 'rejected');
        $this->getJson($detail)->assertOk()
            ->assertJsonPath('data.pharmacy', $this->stock->pharmacy->name_en)
            ->assertJsonPath('data.items.0.quantity', 2)
            ->assertJsonPath('data.pickup_deadline', null)
            ->assertJsonMissingPath('data.pickup_code');
        $this->postJson($detail.'/pickup-code')->assertConflict();

        $this->app['auth']->forgetGuards();
        $this->actingAs($this->owner, 'web')
            ->patchJson($this->endpoint($current), ['status' => 'confirmed'])->assertOk();
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->customer, 'web')->getJson($detail)->assertOk()
            ->assertJsonPath('data.status', 'confirmed')->assertJsonMissingPath('data.pickup_code');
        $code = $this->postJson($detail.'/pickup-code')->assertCreated()->json('data.pickup_code');
        $this->assertMatchesRegularExpression('/^\d{6}$/D', $code);
        $this->postJson($detail.'/pickup-code')->assertCreated()->assertJsonPath('data.pickup_code', $code);
    }

    public function test_customer_history_sorts_before_pagination_and_validates_options(): void
    {
        $first = $this->reserve(2, 'history-first');
        $second = $this->reserve(1, 'history-second');
        $this->actingAs($this->customer, 'web');
        $url = '/api/v1/reservations?status=all&per_page=1';
        foreach (['oldest' => $first, 'newest' => $second, 'amount_asc' => $second, 'amount_desc' => $first] as $sort => $top) {
            $this->getJson($url.'&sort='.$sort)->assertOk()->assertJsonPath('last_page', 2)
                ->assertJsonPath('data.0.id', $top->id);
            $this->getJson($url.'&sort='.$sort.'&page=2')->assertOk()
                ->assertJsonPath('data.0.id', $top === $first ? $second->id : $first->id);
        }
        $this->getJson('/api/v1/reservations?sort=unknown&per_page=0')
            ->assertUnprocessable()->assertJsonValidationErrors(['sort', 'per_page']);
    }

    private function reserve(int $quantity, string $key): Reservation
    {
        return app(CreateReservationAction::class)->execute($this->customer, [
            'pharmacy_id' => $this->stock->pharmacy_id,
            'idempotency_key' => $key,
            'items' => [['inventory_item_id' => $this->stock->id, 'quantity' => $quantity]],
        ]);
    }

    private function endpoint(Reservation $reservation): string
    {
        return '/api/v1/pharmacy-operations/reservations/'.$reservation->id;
    }
}
