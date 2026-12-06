<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use Dompdf\Dompdf;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\HeaderUtils;

class PickupReceiptController extends Controller
{
    public function __invoke(Request $request, Reservation $reservation): Response
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        abort_unless((int) $reservation->user_id === (int) $user->id && $reservation->status === ReservationStatus::Completed, 404);

        $reservation->load(['pharmacy:id,name_en', 'items' => fn ($items) => $items->orderBy('id')]);
        $stripeTestAmountCents = $reservation->sandboxPayment()->whereNotNull('paid_at')->value('usd_cents');
        $pdf = new Dompdf(['defaultFont' => 'DejaVu Sans', 'isRemoteEnabled' => false]);
        $pdf->setPaper('A4');
        $pdf->loadHtml(view('customer-pickup-receipt', [
            'reservation' => $reservation,
            'pickedUpAt' => $reservation->status_changed_at?->timezone('Asia/Amman')->format('d M Y, H:i T'),
            'pricing' => $reservation->pickupReceipt(),
            'stripeTestAmountUsd' => $stripeTestAmountCents === null ? null : number_format($stripeTestAmountCents / 100, 2, '.', ''),
        ])->render(), 'UTF-8');
        $pdf->render();

        $code = preg_replace('/[^a-zA-Z0-9_-]/', '', $reservation->code) ?: $reservation->id;
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => HeaderUtils::makeDisposition($disposition, 'Mawjood-receipt-'.$code.'.pdf'),
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
