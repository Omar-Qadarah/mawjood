<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Medicine photos · Mawjood</title>
    <link rel="stylesheet" href="{{ asset('css/demo-medicine-photos.css') }}">
</head>
<body>
    <main>
        <header>
            <a href="{{ route('customer.home') }}">Mawjood</a>
            <h1>Medicine photos</h1>
            <p>Medicine package photos and contents views for the Mawjood demo. Some photos show packaging from other markets. Generated illustrations are labeled.</p>
        </header>
        <div class="medicines">
            @foreach ($medicines as $medicine)
                <article>
                    <h2>{{ $medicine->name_en }}</h2>
                    <p>{{ $medicine->strength_text }} · {{ (float) $medicine->pack_size }} {{ $medicine->pack_unit }}</p>
                    <details>
                        <summary>Medicine details</summary>
                        <dl>
                            <dt>Arabic name</dt>
                            <dd lang="ar" dir="auto">{{ $medicine->name_ar }}</dd>
                            <dt>Active ingredient</dt>
                            <dd>{{ $medicine->generic_name_en }}</dd>
                            <dt>Manufacturer</dt>
                            <dd>{{ $medicine->manufacturer_name }}</dd>
                            <dt>Dosage form and route</dt>
                            <dd>{{ ucfirst($medicine->dosage_form) }} · {{ ucfirst($medicine->route) }}</dd>
                            <dt>Dispensing class</dt>
                            <dd>{{ match (strtolower($medicine->dispensing_class ?? '')) {
                                'otc' => 'Over the counter',
                                'prescription' => 'Prescription',
                                default => 'Unconfirmed',
                            } }}</dd>
                            @if ($medicine->barcode)
                                <dt>Barcode</dt>
                                <dd>{{ $medicine->barcode }}</dd>
                            @endif
                            @if ($medicine->official_price !== null)
                                <dt>Catalog price</dt>
                                <dd>{{ number_format((float) $medicine->official_price, 2) }} {{ $medicine->currency }}</dd>
                            @endif
                        </dl>
                        @foreach ($productSources[$medicine->id] as $source)
                            <a href="{{ $source }}">{{ parse_url($source, PHP_URL_HOST) }}</a>@unless ($loop->last) · @endunless
                        @endforeach
                    </details>
                    <div class="photos">
                        @forelse ($medicine->demo_photos ?? [] as $kind => $photo)
                            <figure>
                                <a href="{{ route('demo.medicines.photo', [$medicine, $kind]) }}">
                                    <img src="{{ route('demo.medicines.photo', [$medicine, $kind]) }}"
                                        alt="{{ $medicine->name_en }} — {{ !empty($photo['illustration']) ? 'demo contents illustration' : strtolower($photoLabels[$kind]) }}" loading="lazy">
                                </a>
                                @if (!empty($photo['illustration']))
                                    <figcaption>Contents · AI-generated demo illustration</figcaption>
                                @else
                                    <figcaption>{{ $photoLabels[$kind] }} · <a href="{{ $photo['source'] }}">{{ $photo['credit'] }}</a></figcaption>
                                @endif
                            </figure>
                        @empty
                            <p>Photo unavailable</p>
                        @endforelse
                    </div>
                    @if (isset($medicine->demo_photos['package']) && !isset($medicine->demo_photos['contents']) && !isset($medicine->demo_photos['combined']))
                        <p class="missing-contents">Contents photo unavailable</p>
                    @endif
                </article>
            @endforeach
        </div>
    </main>
</body>
</html>
