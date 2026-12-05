<?php

namespace App\Http\Resources\Api\V1\Reservation;

use App\Actions\Reservation\PrescriptionReservationHistory;
use App\Support\StripeReservationSandbox;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReservationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $history = app(PrescriptionReservationHistory::class);
        $chain = $this->prescriptionContinuation()->exists() ? null : $history->ancestors($this->resource);
        $remaining = $chain ? $history->remaining($chain) : null;

        return [
            'id' => $this->id,
            'code' => $this->code,
            'pharmacy_id' => $this->pharmacy_id,
            'prescription_id' => $this->prescription_id,
            'pickup_documents_required' => $this->requiresPickupDocuments(),
            'pickup_documents_uploaded' => $this->acceptsPickupDocuments() && $this->hasPickupDocuments(),
            'reusable_pickup_documents' => ! empty($remaining['items']) && $history->reusablePickupDocuments($chain) !== null,
            'prescription_remainder' => ! empty($remaining['items']) ? array_diff_key($remaining, ['accounted_failed_ids' => true]) : null,
            'status' => $this->status->value,
            'status_changed_at' => $this->status_changed_at,
            'response_deadline' => $this->response_deadline,
            'pickup_deadline' => $this->pickup_deadline,
            'customer_note' => $this->customer_note,
            'pricing' => $this->pricing(),
            'decline_message' => $this->customerDeclineMessage(),
            'receipt' => $this->pickupReceipt(),
            'stripe_sandbox' => StripeReservationSandbox::summary($this->resource, $request->user()),
            'items' => $this->items->map(fn ($line) => [
                'inventory_item_id' => $line->inventory_item_id,
                'medicine_name_snapshot' => $line->medicine_name_snapshot,
                'quantity' => $line->quantity,
                'unit_price' => $line->unit_price,
            ]),
        ];
    }
}
