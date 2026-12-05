<?php

namespace App\Models;

use App\Enums\ReservationStatus;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class Prescription extends Model
{
    protected $fillable = ['user_id', 'image_path', 'picker_id_path', 'status', 'delete_after'];

    protected $hidden = ['image_path', 'picker_id_path', 'extracted_payload'];

    public function hasPickupDocuments(): bool
    {
        return $this->image_path !== null && $this->picker_id_path !== null && $this->image_deleted_at === null
            && Storage::disk('prescriptions')->exists($this->image_path)
            && Storage::disk('prescriptions')->exists($this->picker_id_path);
    }

    public function activeReservations(): HasMany
    {
        return $this->hasMany(Reservation::class)->whereIn('status', [
            ReservationStatus::Pending->value,
            ReservationStatus::Confirmed->value,
        ]);
    }

    public function scopeDueForImagePurge(Builder $query, CarbonInterface $cutoff): Builder
    {
        return $query->whereNotNull('image_path')->whereNull('image_deleted_at')
            ->where('delete_after', '<=', $cutoff);
    }

    protected function casts(): array
    {
        return ['delete_after' => 'datetime', 'image_deleted_at' => 'datetime'];
    }
}
