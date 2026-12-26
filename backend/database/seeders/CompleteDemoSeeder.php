<?php

namespace Database\Seeders;

use App\Actions\Inventory\RecordStockMovementAction;
use App\Actions\Prescription\UploadPrescriptionAction;
use App\Actions\Reservation\CancelReservationAction;
use App\Actions\Reservation\CompleteReservationAction;
use App\Actions\Reservation\CreateReservationAction;
use App\Actions\Reservation\ExpireReservationAction;
use App\Actions\Reservation\IssuePickupCodeAction;
use App\Actions\Reservation\ReviewReservationAction;
use App\Enums\InventoryBatchStatus;
use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\Prescription;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class CompleteDemoSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing') || User::exists() || Pharmacy::exists()) {
            throw new RuntimeException('Run CompleteDemoSeeder in an empty local or testing database.');
        }

        $imagePaths = [];
        try {
            DB::transaction(function () use (&$imagePaths): void {
                $this->call([AdminUserSeeder::class, DemoMedicineSeeder::class]);
                $admin = User::where('platform_role', PlatformRole::Admin->value)->sole();
                $medicines = Medicine::orderBy('id')->get()->values();
                $customer = $this->user('Lina Haddad', 'lina.customer', env('DEMO_CUSTOMER_PASSWORD'));
                $owner = $this->user('Sami Nasser', 'sami.owner', env('DEMO_OWNER_PASSWORD'));
                $pharmacies = $this->pharmacies($admin, $owner);
                $this->stockAndReservations($pharmacies, $medicines, $customer, $imagePaths);
            });
        } catch (Throwable $exception) {
            Storage::disk('prescriptions')->delete($imagePaths);

            throw $exception;
        }
    }

    private function user(string $name, string $address, ?string $password = null, bool $active = true): User
    {
        return User::forceCreate([
            'name' => $name,
            'email' => $address.'@mawjood.example.test',
            'password' => $password ?: Str::random(32),
            'platform_role' => PlatformRole::Customer,
            'locale' => 'en',
            'is_active' => $active,
        ]);
    }

    private function pharmacies(User $admin, User $featuredOwner): array
    {
        $branches = [
            ['Cedar', 'الأرز'], ['Jasmine', 'الياسمين'], ['Olive Grove', 'بستان الزيتون'],
        ];
        $names = ['Yousef', 'Rana', 'Hala', 'Kareem', 'Nour', 'Dina', 'Salma', 'Omar', 'Maya', 'Tariq', 'Hind', 'Farah'];
        $families = ['Haddad', 'Nasser', 'Saleh', 'Awad', 'Zoubi', 'Hamdan', 'Khoury', 'Rashdan', 'Amin', 'Khalil', 'Habash', 'Sharif'];
        $cityNames = ['عمان', 'إربد', 'الزرقاء', 'المفرق', 'عجلون', 'جرش', 'مادبا', 'السلط', 'الكرك', 'الطفيلة', 'معان', 'العقبة'];
        $pharmacies = [];
        $now = now();

        foreach (array_values(array_keys(config('jordan'))) as $index => $governorate) {
            $place = config("jordan.{$governorate}");
            $owner = $index === 0 ? $featuredOwner : $this->user($names[$index].' '.$families[$index], 'owner.'.$index);
            $staff = $this->user($names[($index + 5) % 12].' '.$families[($index + 2) % 12], 'staff.'.$index);

            foreach ($branches as $position => [$brand, $arabic]) {
                $number = 3 * $index + $position;
                $status = $position < 2 ? PharmacyStatus::Active : ($index % 3 === 0 ? PharmacyStatus::Suspended : PharmacyStatus::Pending);
                $daysAgo = $number < 30 ? ($number * 7) % 30 : [0, 1, 1, 3, 4, 6][$number - 30];
                $date = $daysAgo === 0 ? $now->copy()->subSeconds($position) : today()->subDays($daysAgo)->setTime(9 + $number % 8, ($number * 13) % 60);
                $pharmacy = Pharmacy::forceCreate([
                    'name_en' => $brand.' '.$place['cities'][0].' Pharmacy',
                    'name_ar' => 'صيدلية '.$arabic.' '.$cityNames[$index],
                    'license_no' => sprintf('MAWJOOD-SAMPLE-%03d', $number + 1),
                    'email' => 'pharmacy.'.($number + 1).'@mawjood.example.test',
                    'address' => 'Demo address, '.$place['cities'][0],
                    'city' => $place['cities'][0],
                    'governorate' => $governorate,
                    'latitude' => $place['center'][0] + ($position - 1) * 0.006,
                    'longitude' => $place['center'][1] + ($position - 1) * 0.008,
                    'opening_hours' => array_map(fn (string $day) => [
                        'day' => $day, 'opens_at' => $position === 1 ? '10:00' : '08:00', 'closes_at' => '21:00',
                    ], ['sat', 'sun', 'mon', 'tue', 'wed', 'thu']),
                    'status' => $status,
                    'created_at' => $date,
                    'updated_at' => $daysAgo > 0 && $position === 2 ? $now->copy()->subMinutes($index * 7) : $date,
                ]);
                foreach ([[$owner, MembershipRole::Owner], [$staff, MembershipRole::Staff]] as [$user, $role]) {
                    Membership::forceCreate([
                        'user_id' => $user->id, 'pharmacy_id' => $pharmacy->id, 'role' => $role,
                        'is_active' => $role === MembershipRole::Owner || $status !== PharmacyStatus::Suspended,
                    ]);
                }
                DB::table('audit_logs')->insert([
                    'actor_id' => $admin->id, 'action' => 'pharmacy.demo_imported',
                    'subject_type' => Pharmacy::class, 'subject_id' => $pharmacy->id,
                    'new_values' => json_encode(['status' => $status->value], JSON_THROW_ON_ERROR),
                    'created_at' => $pharmacy->updated_at,
                ]);
                if ($status === PharmacyStatus::Active) {
                    $pharmacies[] = [$pharmacy, $owner];
                }
            }
        }

        foreach (range(0, 11) as $index) {
            $this->user($names[($index + 1) % 12].' '.$families[($index + 6) % 12], 'customer.'.$index, active: $index % 7 !== 0);
        }

        return $pharmacies;
    }

    private function stockAndReservations(array $pharmacies, Collection $medicines, User $featuredCustomer, array &$imagePaths): void
    {
        $movements = app(RecordStockMovementAction::class);
        $activeCustomers = User::where('platform_role', PlatformRole::Customer->value)->where('is_active', true)
            ->where('email', 'like', 'customer.%')->orderBy('id')->get()->values();
        $now = now();

        foreach ($pharmacies as $index => [$pharmacy, $owner]) {
            // These sample bookings have no pickup ID. Keep prescription items in the inventory only.
            $offset = $index * 3 % $medicines->count();
            $rotated = $medicines->slice($offset)->concat($medicines->take($offset));
            $bookable = $rotated->where('dispensing_class', 'otc')->take(2);
            if ($bookable->count() < 2) {
                throw new RuntimeException('Demo reservations need at least two OTC medicines.');
            }
            $stock = $bookable->concat($rotated->whereNotIn('id', $bookable->pluck('id')))->values();
            $items = [];
            Date::withTestNow($pharmacy->created_at, function () use ($index, $pharmacy, $owner, $stock, $movements, $now, &$items): void {
                foreach (range(0, 3) as $position) {
                    $medicine = $stock[$position];
                    $item = $pharmacy->inventoryItems()->create([
                        'medicine_id' => $medicine->id, 'is_listed' => $position < 3 || $index % 3 !== 0,
                        'selling_price' => number_format(1.25 + (($index + $position * 3) % 24) * 0.25, 3, '.', ''),
                        'stock_verified_at' => now(),
                    ]);
                    $receipt = $movements->execute($item, $owner->id, [
                        'batch_no' => sprintf('MW-%02d-%d-A', $index + 1, $position + 1),
                        'expiry_date' => $now->copy()->setTimezone('Asia/Amman')->addDays($position === 2 ? 10 + $index % 12 : 125 + $index * 3)->toDateString(),
                        'quantity' => $position === 2 ? 4 : 20 + ($index * 7 + $position * 11) % 62,
                        'reason' => 'Demo opening stock',
                    ]);
                    if ($position === 0) {
                        $surplus = $movements->execute($item, $owner->id, [
                            'batch_no' => sprintf('MW-%02d-1-B', $index + 1),
                            'expiry_date' => $now->copy()->setTimezone('Asia/Amman')->addDays(155)->toDateString(),
                            'quantity' => 12 + $index, 'reason' => 'Demo second delivery',
                        ]);
                        if ($index % 4 === 0) {
                            $surplus->batch->update(['status' => InventoryBatchStatus::Quarantined]);
                        }
                        $movements->execute($item, $owner->id, ['quantity' => -2, 'reason' => 'Demo stock count correction'], $receipt->batch_id);
                    }
                    $items[] = $item;
                }
            });

            $customer = $index === 0 ? $featuredCustomer : $activeCustomers[$index % $activeCustomers->count()];
            $prescription = null;
            if ($index % 5 === 0) {
                $prescription = app(UploadPrescriptionAction::class)->execute($customer, new UploadedFile(
                    __DIR__.'/data/demo_prescription.png', 'demo-prescription.png', 'image/png', null, true,
                ));
                $imagePaths[] = $prescription->image_path;
                $this->ai($customer, 'prescription_read', $prescription, 'ok', $now);
            }
            $this->ai($customer, 'smart_search', null, $index % 8 === 0 ? 'rejected' : 'ok', $now->copy()->subHours($index));

            $this->reservation($index, $pharmacy, $owner, $customer, $items[0], ReservationStatus::Completed,
                $now->copy()->subDays(1 + $index % 17));
            $status = [ReservationStatus::Pending, ReservationStatus::Confirmed, ReservationStatus::Expired,
                ReservationStatus::Rejected, ReservationStatus::Cancelled, ReservationStatus::Completed][$index % 6];
            $time = match ($status) {
                ReservationStatus::Pending, ReservationStatus::Confirmed => $now,
                ReservationStatus::Expired => $now->copy()->subHours(2),
                default => $now->copy()->subDays(1 + $index % 9),
            };
            $this->reservation($index, $pharmacy, $owner, $customer, $items[1], $status, $time,
                $status === ReservationStatus::Pending || $status === ReservationStatus::Confirmed ? $prescription : null);
        }

        Prescription::forceCreate([
            'user_id' => $featuredCustomer->id, 'status' => 'confirmed',
            'created_at' => $now->copy()->subDays(8), 'updated_at' => $now->copy()->subDays(4),
            'delete_after' => $now->copy()->subDays(5), 'image_deleted_at' => $now->copy()->subDays(4),
        ]);
    }

    private function reservation(int $index, Pharmacy $pharmacy, User $owner, User $customer, InventoryItem $item,
        ReservationStatus $status, CarbonInterface $time, ?Prescription $prescription = null): void
    {
        $reservation = Date::withTestNow($time->max($pharmacy->created_at), function () use ($index, $pharmacy, $owner, $customer, $item, $status, $prescription) {
            $reservation = app(CreateReservationAction::class)->execute($customer, [
                'idempotency_key' => 'demo-site-'.$index.'-'.$item->id,
                'pharmacy_id' => $pharmacy->id,
                'prescription_id' => $prescription?->id,
                'items' => [['inventory_item_id' => $item->id, 'quantity' => 1 + $index % 3]],
            ]);
            $review = app(ReviewReservationAction::class);
            if ($status === ReservationStatus::Confirmed || $status === ReservationStatus::Completed) {
                $reservation = $review->execute($reservation, $owner, ReservationStatus::Confirmed, null);
                if ($status === ReservationStatus::Completed) {
                    $code = app(IssuePickupCodeAction::class)->execute($reservation, $customer);
                    app(CompleteReservationAction::class)->execute($reservation, $owner, $code);
                }
            } elseif ($status === ReservationStatus::Rejected) {
                $review->execute($reservation, $owner, $status, ReservationDeclineReason::UnableToFulfill);
            } elseif ($status === ReservationStatus::Cancelled) {
                app(CancelReservationAction::class)->execute($reservation, $owner);
            }

            return $reservation;
        });

        if ($status === ReservationStatus::Expired) {
            app(ExpireReservationAction::class)->execute($reservation->id, $customer->id, now());
        }
    }

    private function ai(User $user, string $feature, ?Prescription $prescription, string $status, CarbonInterface $createdAt): void
    {
        DB::table('ai_requests')->insert([
            'user_id' => $user->id, 'feature' => $feature, 'model' => 'demo-fixture',
            'status' => $status, 'prescription_id' => $prescription?->id,
            'latency_ms' => $status === 'ok' ? 420 : null,
            'input_tokens' => $status === 'ok' ? 140 : null,
            'output_tokens' => $status === 'ok' ? 45 : null,
            'error_code' => $status === 'rejected' ? 'demo_invalid_query' : null,
            'created_at' => $createdAt,
        ]);
    }
}
