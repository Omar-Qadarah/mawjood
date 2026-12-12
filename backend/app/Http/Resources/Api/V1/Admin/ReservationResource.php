<?php

namespace App\Http\Resources\Api\V1\Admin;

use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class ReservationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $admin = $request->routeIs('api.v1.admin.reservations.*');
        $ownerList = $request->routeIs('api.v1.pharmacy-operations.reservations.index');

        return [
            'id' => $this->id,
            'code' => $this->code,
            'pharmacy' => [
                'id' => $this->pharmacy->id,
                'name_en' => $this->pharmacy->name_en,
                ...($admin ? ['name_ar' => $this->pharmacy->name_ar, 'governorate' => $this->pharmacy->governorate] : []),
            ],
            $this->mergeWhen($this->relationLoaded('user'), fn () => [
                'customer' => ['name' => $this->user->name,
                    ...($admin ? ['id' => $this->user->id, 'anonymized' => $this->user->anonymized_at !== null] : [])],
                'created_at' => $this->created_at,
                'customer_note' => $this->customer_note,
                'pricing' => $this->pricing(),
            ]),
            $this->mergeWhen($request->routeIs('api.v1.pharmacy-operations.*'), fn () => [
                'created_at' => $this->created_at,
                'customer_note' => $this->customer_note,
                'pricing' => $this->pricing(),
                'governorate' => $this->pharmacy->governorate,
                'payment_status' => $this->paymentStatus(),
                'status_history' => $this->whenHas('owner_status_history'),
                'stock_blocked' => $this->attention_reason === \App\Models\Reservation::INSUFFICIENT_ELIGIBLE_STOCK,
                'packages' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                    'name_en' => $item->inventoryItem?->medicine?->name_en ?? $item->medicine_name_snapshot,
                    'name_ar' => $item->inventoryItem?->medicine?->name_ar,
                    'strength_text' => $item->inventoryItem?->medicine?->strength_text,
                    'pack_size' => $item->inventoryItem?->medicine?->pack_size,
                    'pack_unit' => $item->inventoryItem?->medicine?->pack_unit,
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                ])),
            ]),
            $this->mergeWhen($request->routeIs('api.v1.admin.reservations.show'), fn () => [
                'status_history' => $this->whenHas('admin_status_history'),
                'payment_method' => $this->sandboxPayment?->paid_at ? 'card' : 'pickup',
            ]),
            'status' => $this->status->value,
            'status_changed_at' => $this->status_changed_at,
            $this->mergeWhen($request->routeIs('api.v1.admin.reservations.index'), fn () => [
                'created_at' => $this->created_at,
                'payment_status' => $this->paymentStatus(),
                'service_fee' => $this->service_fee,
                'pricing_currency' => $this->pricing_currency,
            ]),
            'response_deadline' => $this->response_deadline,
            'pickup_deadline' => $this->pickup_deadline,
            'held_quantity' => $this->whenHas('held_quantity', fn () => (int) $this->held_quantity),
            'rejection_reason' => $this->when($this->relationLoaded('items') && !$request->routeIs('api.v1.pharmacy-operations.reservations.index'), fn () => $this->rejection_reason),
            'decline_reason' => $this->when($this->relationLoaded('items') && !$request->routeIs('api.v1.pharmacy-operations.reservations.index'), fn () => $this->declineReason()?->label()),
            'decline_reasons' => $this->when($this->relationLoaded('items') && !$request->routeIs('api.v1.pharmacy-operations.reservations.index') && $this->status === ReservationStatus::Pending,
                fn () => collect(ReservationDeclineReason::cases())->map(fn (ReservationDeclineReason $reason) => [
                    'value' => $reason->value, 'label' => $reason->label(),
                ])),
            'attention_reason' => $this->when($this->relationLoaded('items') && !$request->routeIs('api.v1.pharmacy-operations.reservations.index'), fn () => $this->attention_reason),
            'customer_cancellation_reason' => $this->whenLoaded('cancellationAudit',
                fn () => $this->cancellationAudit->new_values['customer_cancellation_reason'] ?? null),
            'pickup_documents_required' => $this->when($this->relationLoaded('items') && !$request->routeIs('api.v1.pharmacy-operations.reservations.index'), fn () => $this->requiresPickupDocuments()),
            'priority_documents' => $this->when($ownerList && $request->boolean('include_priorities') && $this->relationLoaded('prescription'),
                fn () => $this->priorityDocuments()),
            'picker_id_image_url' => $this->when(!$ownerList && $this->relationLoaded('prescription'), fn () => $this->prescription && $this->acceptsPickupDocuments()
                && $this->requiresPickupDocuments() && $this->hasPickupDocuments()
                    ? route('api.v1.reservations.prescription.picker-id', ['reservation' => $this->id], absolute: false)
                    : null),
            'prescription_image_url' => $this->when(!$ownerList && $this->relationLoaded('prescription'), fn () => $this->prescription && $this->acceptsPickupDocuments()
                && (int) $this->prescription->user_id === (int) $this->user_id
                && ($this->prescription->picker_id_path === null || $this->requiresPickupDocuments())
                && $this->prescription->image_path && ! $this->prescription->image_deleted_at
                    ? route('api.v1.reservations.prescription.image', ['reservation' => $this->id], absolute: false)
                    : null),
            'receipt' => $this->when($this->relationLoaded('items') && !$request->routeIs('api.v1.pharmacy-operations.reservations.index'), fn () => $this->pickupReceipt()),
            'items' => $this->when($this->relationLoaded('items') && !$request->routeIs('api.v1.pharmacy-operations.reservations.index'), fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'medicine_name_snapshot' => $item->medicine_name_snapshot,
                ...($admin ? [
                    'name_ar' => $item->inventoryItem?->medicine?->name_ar,
                    'strength_text' => $item->inventoryItem?->medicine?->strength_text,
                ] : []),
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

    private function paymentStatus(): ?string
    {
        $payment = $this->sandboxPayment;
        if ($payment?->paid_at) {
            return match ($payment->expiry_refund_status) {
                'succeeded' => 'card_refunded',
                'partial' => 'card_partially_refunded',
                default => 'card_paid',
            };
        }

        if ($this->pickup_payment_method === 'card') {
            return $this->status === ReservationStatus::Confirmed && $this->pickup_deadline?->isFuture()
                ? 'card_pending' : 'card_unpaid';
        }

        return null;
    }

    private function priorityDocuments(): ?array
    {
        if (! $this->requiresPickupDocuments()) {
            return null;
        }

        $prescription = $this->prescription;
        if (! $prescription || (int) $prescription->user_id !== (int) $this->user_id || $prescription->image_deleted_at !== null) {
            return ['prescription' => false, 'identity' => false];
        }

        $disk = Storage::disk('prescriptions');

        return [
            'prescription' => (bool) $prescription->image_path && $disk->exists($prescription->image_path),
            'identity' => (bool) $prescription->picker_id_path && $disk->exists($prescription->picker_id_path),
        ];
    }
}
