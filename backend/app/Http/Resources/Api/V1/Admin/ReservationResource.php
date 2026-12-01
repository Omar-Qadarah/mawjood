<?php

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReservationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'pharmacy' => [
                'id' => $this->pharmacy->id,
                'name_en' => $this->pharmacy->name_en,
            ],
            $this->mergeWhen($this->relationLoaded('user'), fn () => [
                'customer' => ['name' => $this->user->name],
                'created_at' => $this->created_at,
                'customer_note' => $this->customer_note,
                'pricing' => $this->pricing(),
            ]),
            'status' => $this->status->value,
            'status_changed_at' => $this->status_changed_at,
            'response_deadline' => $this->response_deadline,
            'pickup_deadline' => $this->pickup_deadline,
            'held_quantity' => $this->whenHas('held_quantity', fn () => (int) $this->held_quantity),
            'rejection_reason' => $this->whenLoaded('items', fn () => $this->rejection_reason),
            'attention_reason' => $this->whenLoaded('items', fn () => $this->attention_reason),
            'prescription_image_url' => $this->whenLoaded('prescription', fn () => $this->prescription->user_id === $this->user_id
                && $this->prescription->image_path && ! $this->prescription->image_deleted_at
                    ? route('api.v1.reservations.prescription.image', ['reservation' => $this->id], absolute: false)
                    : null),
            'receipt' => $this->whenLoaded('items', fn () => $this->pickupReceipt()),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'medicine_name_snapshot' => $item->medicine_name_snapshot,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'allocations' => $item->allocations->map(fn ($allocation) => [
                    'id' => $allocation->id,
                    'batch_no' => $allocation->batch->batch_no,
                    'quantity' => $allocation->quantity,
                    'status' => $allocation->status->value,
                ]),
            ])),
        ];
    }
}
