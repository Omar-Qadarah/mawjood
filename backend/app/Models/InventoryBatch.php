<?php

namespace App\Models;

use App\Enums\InventoryBatchStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InventoryBatch extends Model
{
    protected $fillable = [
        'inventory_item_id', 'batch_no', 'expiry_date', 'quantity_on_hand', 'quantity_held', 'status',
        'purchase_unit_cost', 'purchase_currency',
    ];

    protected function casts(): array
    {
        return [
            'expiry_date' => 'date',
            'quantity_on_hand' => 'integer',
            'quantity_held' => 'integer',
            'status' => InventoryBatchStatus::class,
            'purchase_unit_cost' => 'decimal:3',
        ];
    }

    public function scopeEligibleOn(Builder $query, string $date): Builder
    {
        return $query->where('status', InventoryBatchStatus::Active->value)
            ->where('expiry_date', '>=', $date);
    }

    public function scopeExpiringSoon(Builder $query): Builder
    {
        $today = today('Asia/Amman');

        return $query->where('quantity_on_hand', '>', 0)->whereBetween('expiry_date', [
            $today->toDateString(),
            $today->copy()->addDays(30)->toDateString(),
        ]);
    }

    public function availableQuantityOn(string $date): int
    {
        $expiryDate = $this->expiry_date instanceof \DateTimeInterface
            ? $this->expiry_date->format('Y-m-d')
            : (string) $this->expiry_date;

        if ($this->status !== InventoryBatchStatus::Active || $expiryDate < $date) {
            return 0;
        }

        return $this->quantity_on_hand - $this->quantity_held;
    }

    public function movements(): HasMany
    {
        return $this->hasMany(InventoryMovement::class, 'batch_id');
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }
}
