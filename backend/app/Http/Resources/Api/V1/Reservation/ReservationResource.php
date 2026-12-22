<?php

namespace App\Http\Resources\Api\V1\Reservation;

use App\Actions\Reservation\PrescriptionReservationHistory;
use App\Enums\ReservationStatus;
use App\Models\ReservationNotification;
use App\Support\CustomerCancellation;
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

        $this->resource->loadMissing([
            'items.inventoryItem.medicine:id,name_ar', 'pharmacy:id,name_en,name_ar,status,phone,city,address,license_no',
            'sandboxPayment:id,reservation_id,usd_cents,expires_at,paid_at,stripe_session_id,expiry_refund_status',
        ]);
        $events = ReservationNotification::where('reservation_id', $this->id)
            ->whereIn('event', ['confirmed', 'refund_started', 'refunded'])->get(['event', 'occurred_at'])->keyBy('event');
        $refund = $this->sandboxPayment?->paid_at && $this->sandboxPayment->expiry_refund_status !== 'failed' ? $events->get('refunded') : null;
        $prescription = $this->prescription;
        $requiresDocuments = $this->requiresPickupDocuments();
        $canPreview = $prescription && $prescription->image_path && ! $prescription->image_deleted_at
            && (int) $prescription->user_id === (int) $request->user()->id
            && (int) $this->user_id === (int) $request->user()->id
            && $this->resource->customerCancellationWindowOpen()
            && (! $prescription->picker_id_path || $requiresDocuments);
        $documentUrls = $canPreview ? array_filter([
            'prescription' => route('api.v1.reservations.documents.prescription', ['reservation' => $this->id], absolute: false),
            'identity' => $prescription->picker_id_path
                ? route('api.v1.reservations.documents.identity', ['reservation' => $this->id], absolute: false) : null,
        ]) : null;

        return [
            'id' => $this->id,
            'code' => $this->code,
            'pharmacy_id' => $this->pharmacy_id,
            'pharmacy' => $this->pharmacy?->name_en,
            'pharmacy_ar' => $this->pharmacy?->name_ar,
            'pharmacy_city' => $this->pharmacy?->city,
            'pharmacy_address' => $this->pharmacy?->address,
            'pharmacy_contact_url' => $this->pharmacy?->contactPhone() !== null
                ? route('customer.pharmacies.profile', $this->pharmacy, absolute: false) : null,
            'created_at' => $this->created_at,
            'prescription_id' => $this->prescription_id,
            'pickup_documents_required' => $requiresDocuments,
            'pickup_documents_uploaded' => $this->acceptsPickupDocuments() && $this->hasPickupDocuments(),
            'pickup_document_urls' => $documentUrls,
            'reusable_pickup_documents' => ! empty($remaining['items']) && $history->reusablePickupDocuments($chain) !== null,
            'prescription_remainder' => ! empty($remaining['items']) ? array_diff_key($remaining, ['accounted_failed_ids' => true]) : null,
            'status' => $this->status->value,
            'confirmed_at' => $events->get('confirmed')?->occurred_at ?? ($this->status === ReservationStatus::Confirmed ? $this->status_changed_at : null),
            'paid_at' => $this->sandboxPayment?->paid_at,
            'payment_status' => $this->resource->paymentStatus(),
            'pharmacy_score' => $this->pharmacy_score,
            'pharmacy_review_comment' => $this->pharmacy_review_comment,
            'status_changed_at' => $this->status_changed_at,
            'response_deadline' => $this->response_deadline,
            'pickup_deadline' => $this->pickup_deadline,
            'customer_note' => $this->customer_note,
            'pricing' => $this->pricing(),
            'decline_reason_code' => $this->decline_reason_code,
            'decline_message' => $this->customerDeclineMessage(),
            'customer_cancellation' => CustomerCancellation::availability($this->resource),
            'customer_cancellation_reason' => $this->status === ReservationStatus::Cancelled
                ? ($this->cancellationAudit?->new_values['customer_cancellation_reason'] ?? null) : null,
            'cancellation_reasons' => CustomerCancellation::REASONS,
            'receipt' => $this->pickupReceipt(),
            'receipt_url' => $this->status === ReservationStatus::Completed
                ? route('api.v1.reservations.receipt', ['reservation' => $this->id], absolute: false) : null,
            'stripe_sandbox' => StripeReservationSandbox::summary($this->resource, $request->user()),
            'pickup_code_state' => StripeReservationSandbox::pickupCodeState($this->resource, $request->user()),
            'refund_status' => $refund ? 'succeeded' : ($this->sandboxPayment?->expiry_refund_status
                ?? ($events->has('refund_started') ? 'pending' : null)),
            'refund_started_at' => $events->get('refund_started')?->occurred_at,
            'card_amount_cents' => $this->sandboxPayment?->paid_at ? $this->sandboxPayment->usd_cents : null,
            'payment_refund' => $refund ? [
                'occurred_at' => $refund->occurred_at->toISOString(),
                'amount_usd_cents' => $this->sandboxPayment->usd_cents,
            ] : null,
            'items' => $this->items->map(fn ($line) => [
                'inventory_item_id' => $line->inventory_item_id,
                'medicine_name_snapshot' => $line->medicine_name_snapshot,
                'medicine_name_ar' => $line->inventoryItem?->medicine?->name_ar,
                'quantity' => $line->quantity,
                'unit_price' => $line->unit_price,
            ]),
        ];
    }
}
