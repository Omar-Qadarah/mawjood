@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
    $arabic = $language === 'ar';
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $arabic ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $arabic ? 'عن موجود' : 'About Mawjood' }}</title>
    <link rel="icon" href="{{ asset('mawjood-tab.png') }}">
    @vite('resources/js/customer/landing.js')
</head>
<body>
    @include('customer.site-header')
    <main class="wrap customer-about">
        <h1>{{ $arabic ? 'عن موجود' : 'About Mawjood' }}</h1>
        <p>{{ $arabic ? 'يساعدك موجود في العثور على دوائك لدى صيدلية وحجزه للاستلام بعد تأكيد الصيدلية.' : 'Mawjood helps you find medicine at a pharmacy and reserve it for pickup after the pharmacy confirms.' }}</p>
        <section id="privacy">
            <h2>{{ $arabic ? 'الخصوصية' : 'Privacy' }}</h2>
            <p>{{ $arabic ? 'يستخدم البحث القريب موقع عنوانك المحفوظ لحساب المسافة إلى الصيدليات.' : 'Nearby search uses your saved address to calculate the distance to pharmacies.' }}</p>
        </section>
        <section id="contact">
            <h2>{{ $arabic ? 'تواصل مع صيدلية' : 'Contact a pharmacy' }}</h2>
            <p><a href="{{ route('customer.pharmacies', ['lang' => $language]) }}">{{ $arabic ? 'اعثر على معلومات الاتصال في دليل الصيدليات.' : 'Find contact information in the pharmacy directory.' }}</a></p>
        </section>
    </main>
</body>
</html>
