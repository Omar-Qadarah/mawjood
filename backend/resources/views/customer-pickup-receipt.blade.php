<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Mawjood pickup receipt</title>
    <style>
        @page { margin: 42pt; }
        body { color: #17333b; font-size: 10pt; line-height: 1.5; }
        .brand { color: #086d63; font-size: 15pt; font-weight: bold; }
        h1 { margin: 4pt 0 12pt; font-size: 24pt; }
        .pickup { margin-bottom: 20pt; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        th, td { padding: 8pt; border-bottom: 1pt solid #dcebe6; text-align: left; vertical-align: top; }
        th { background: #e5f3ee; }
        .number { text-align: right; }
        .medicine { overflow-wrap: break-word; }
        .totals { width: 52%; margin-left: 48%; margin-top: 14pt; page-break-inside: avoid; }
        .total td { font-weight: bold; }
        .payment { margin-top: 14pt; page-break-inside: avoid; }
    </style>
</head>
<body>
    <div class="brand">Mawjood</div>
    <h1>Pickup receipt</h1>

    <div class="pickup">
        <div><strong>Pharmacy</strong> {{ $reservation->pharmacy->name_en }}</div>
        <div><strong>Reservation</strong> {{ $reservation->code }}</div>
        <div><strong>Picked up</strong> {{ $pickedUpAt ?? 'Time unavailable' }}</div>
    </div>

    <table>
        <thead>
            <tr>
                <th style="width: 60%">Medicine</th>
                <th class="number" style="width: 12%">Qty</th>
                <th class="number" style="width: 28%">Unit price</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($reservation->items as $item)
                <tr>
                    <td class="medicine">{{ $item->medicine_name_snapshot }}</td>
                    <td class="number">{{ $item->quantity }}</td>
                    <td class="number">{{ $item->unit_price ?? '—' }}{{ $item->unit_price !== null && $pricing ? ' '.$pricing['currency'] : '' }}</td>
                </tr>
            @empty
                <tr><td colspan="3">Medicine details unavailable.</td></tr>
            @endforelse
        </tbody>
    </table>

    @if ($pricing)
        <table class="totals">
            <tr><td>Subtotal</td><td class="number">{{ $pricing['subtotal'] }} {{ $pricing['currency'] }}</td></tr>
            <tr><td>Service fee</td><td class="number">{{ $pricing['service_fee'] }} {{ $pricing['currency'] }}</td></tr>
            <tr class="total"><td>Total</td><td class="number">{{ $pricing['total'] }} {{ $pricing['currency'] }}</td></tr>
        </table>
    @else
        <p>Pricing unavailable.</p>
    @endif
    <p class="payment"><strong>Payment</strong>
        @if ($stripeTestAmountUsd !== null)
            Paid via Stripe (simulation) · USD {{ $stripeTestAmountUsd }}
        @else
            Paid in cash at pickup
        @endif
    </p>
</body>
</html>
