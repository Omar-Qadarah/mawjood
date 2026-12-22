<?php

namespace App\Models;

use App\Enums\PharmacyStatus;
use App\Support\PharmacyPhone;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Pharmacy extends Model
{
    public function insuranceCompanies(): \Illuminate\Database\Eloquent\Relations\BelongsToMany
    {
        return $this->belongsToMany(InsuranceCompany::class);
    }

    public function acceptedInsurers(): \Illuminate\Database\Eloquent\Relations\BelongsToMany
    {
        return $this->insuranceCompanies()->where('insurance_companies.is_active', true)->orderBy('insurance_companies.name');
    }

    use HasFactory;

    protected $fillable = [
        'name_ar',
        'name_en',
        'license_no',
        'phone',
        'email',
        'address',
        'city',
        'governorate',
        'latitude',
        'longitude',
        'opening_hours',
    ];

    protected $attributes = [
        'status' => PharmacyStatus::Pending->value,
    ];

    protected $hidden = ['cover_photo_path', 'profile_photo_path'];

    protected function casts(): array
    {
        return [
            'status' => PharmacyStatus::class,
            'latitude' => 'decimal:6',
            'longitude' => 'decimal:6',
            'opening_hours' => 'array',
        ];
    }

    public function photoPath(string $photo): ?string
    {
        $path = match ($photo) {
            'cover' => $this->cover_photo_path,
            'profile' => $this->profile_photo_path,
        };

        if (app()->isLocal() && str_starts_with($path ?? '', 'directory-pharmacy-photos/')) {
            $storefront = 'directory-pharmacy-photos/storefronts/'.hash('sha256', $this->getKey().'|'.$path).'.webp';
            if (\Illuminate\Support\Facades\Storage::disk('local')->exists($storefront)) {
                return $storefront;
            }
        }

        return $path;
    }

    public function photoUrl(string $photo): ?string
    {
        $path = $this->photoPath($photo);

        return $path ? route('customer.pharmacies.photo', [$this, $photo, 'v' => substr(hash('sha256', $path), 0, 12)],
            absolute: false) : null;
    }

    public function contactPhone(): ?string
    {
        if ($this->status !== PharmacyStatus::Active || $this->phone === null) {
            return null;
        }

        $phone = PharmacyPhone::normalize($this->phone);

        return $phone !== null && preg_match(PharmacyPhone::PATTERN, $phone) === 1 ? $phone : null;
    }

    public function isOpenAt(CarbonInterface $time): ?bool
    {
        $day = strtolower($time->format('l'));
        $clock = $time->format('H:i');
        $hours = $this->opening_hours;

        if (!$hours) {
            return null;
        }

        if (!array_is_list($hours)) {
            $entry = $hours[$day] ?? null;
            if (!is_string($entry) || !preg_match('/^(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})$/u', $entry, $times)) {
                return null;
            }
            return $times[1] <= $clock && $times[2] > $clock;
        }

        $slots = collect($hours)->filter(fn ($slot) => is_array($slot) && isset($slot['opens_at'], $slot['closes_at']));
        if ($slots->isEmpty()) {
            return null;
        }
        $dated = $slots->where('date', $time->toDateString());

        return ($dated->isNotEmpty() ? $dated : $slots->where('day', $day))
            ->contains(fn ($slot) => $slot['opens_at'] <= $clock && $slot['closes_at'] > $clock);
    }

    public function scopeSearchDirectory(Builder $query, ?string $search): Builder
    {
        if ($search === null || $search === '') {
            return $query;
        }

        $pattern = '%'.$search.'%';

        return $query->where(fn (Builder $matches) => $matches->where('name_ar', 'like', $pattern)
            ->orWhere('name_en', 'like', $pattern)
            ->orWhere('license_no', 'like', $pattern)
            ->orWhere('city', 'like', $pattern)
            ->orWhere('governorate', 'like', $pattern));
    }

    public function scopeSearchable(Builder $query): Builder
    {
        return $query->where('status', PharmacyStatus::Active->value);
    }

    public function scopeWithCustomerRating(Builder $query): Builder
    {
        $rated = fn (Builder $reservations) => $reservations->ratedByCustomer();

        return $query->withAvg(['reservations as average_score' => $rated], 'pharmacy_score')
            ->withCount(['reservations as rating_count' => $rated]);
    }

    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class);
    }

    public function latestRegistrationReview(): HasOne
    {
        return $this->hasOne(ReviewRequest::class)->ofMany(['id' => 'max'], fn (Builder $review) => $review
            ->where('type', ReviewRequest::REGISTRATION));
    }

    public function reviewRequests(): HasMany
    {
        return $this->hasMany(ReviewRequest::class);
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'memberships')
            ->withPivot(['id', 'role', 'is_active'])
            ->withTimestamps();
    }

    public function inventoryItems(): HasMany
    {
        return $this->hasMany(InventoryItem::class);
    }
}
