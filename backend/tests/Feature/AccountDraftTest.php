<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Models\AccountDraft;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AccountDraftTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/account-drafts';

    public function test_booking_retries_conflicts_and_removal_are_scoped_to_the_account(): void
    {
        $customer = User::factory()->create()->refresh();
        $other = User::factory()->create()->refresh();
        $this->actingAs($customer, 'web');
        $version = (string) Str::uuid();
        $input = [
            'account' => (string) $customer->id, 'slot' => 'booking.1', 'base' => null,
            'version' => $version, 'content' => ['items' => [['id' => 1, 'quantity' => 2]]],
        ];
        $this->putJson(self::URL, ['account' => (string) $other->id] + $input)->assertForbidden();
        $this->putJson(self::URL, $input)->assertOk()->assertExactJson(['version' => $version]);
        $this->putJson(self::URL, $input)->assertOk()->assertExactJson(['version' => $version]);
        $delete = ['version' => (string) Str::uuid(), 'content' => null] + $input;
        $this->putJson(self::URL, $delete)->assertConflict()->assertExactJson(['code' => 'draft_changed', 'version' => $version]);
        $this->assertSame($input['content'], AccountDraft::sole()->content);
        $this->assertSame([], AccountDraft::forPage($other, 'customer'));
        $this->putJson(self::URL, ['base' => $version] + $delete)->assertOk()->assertExactJson(['version' => null]);
        $this->assertDatabaseCount('account_drafts', 0);
    }

    public function test_stock_drafts_require_an_active_membership_for_the_selected_pharmacy(): void
    {
        $owner = User::factory()->create()->refresh();
        $pharmacy = Pharmacy::create([
            'name_en' => 'Draft', 'name_ar' => 'Draft', 'license_no' => 'OWNER-DRAFT',
            'address' => 'Amman', 'city' => 'Amman', 'governorate' => 'Amman',
            'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        Membership::forceCreate(['user_id' => $owner->id, 'pharmacy_id' => $pharmacy->id,
            'role' => MembershipRole::Owner, 'is_active' => true]);
        $this->actingAs($owner, 'web');
        $input = [
            'account' => (string) $owner->id, 'slot' => 'stock.create', 'base' => null,
            'version' => (string) Str::uuid(), 'content' => ['kind' => 'create', 'snapshot' => 'start', 'pharmacy' => $pharmacy->id + 1],
        ];
        $this->putJson(self::URL, $input)->assertForbidden();
        $input['content']['pharmacy'] = $pharmacy->id;
        $this->putJson(self::URL, $input)->assertOk()->assertExactJson(['version' => $input['version']]);
        $this->assertSame($input['content'], AccountDraft::sole()->content);
    }
}
