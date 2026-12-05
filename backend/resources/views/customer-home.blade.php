@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
    $arabic = $language === 'ar';
    $locale = ['lang' => $language];
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $arabic ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $arabic ? 'موجود · اعثر على دوائك' : 'Mawjood · Find medicine for pickup' }}</title>
    <link rel="icon" href="{{ asset('mawjood-tab.png') }}">
    @vite('resources/js/customer/landing.js')
</head>
<body data-mobile-art="{{ asset('images/customer/mobile.png') }}"
      data-handoff-art="{{ asset('images/customer/handoff.png') }}"
      data-route-art="{{ asset('images/customer/route.png') }}"
      data-empty-door-art="{{ asset('images/customer/empty-door.png') }}">
@include('customer.site-header')
<main>
    <section class="hero" aria-labelledby="title">
        <div class="wrap copy">
            <h1 id="title">{{ $arabic ? 'اعثر عليه بالقرب منك. واستلمه.' : 'Find it nearby. Pick it up.' }}</h1>
            <p class="description">{{ $arabic ? 'ابحث عن دوائك واعثر على صيدلية قريبة يتوفر فيها. قارن الأسعار وساعات العمل، واحجزه عبر الموقع، ثم استلمه بعد تأكيد الصيدلية.' : 'Search for a medicine to find nearby pharmacies with it in stock. Compare prices, check hours, choose a pharmacy, and reserve your medicine online. Pick it up after the pharmacy confirms.' }}</p>
            <p class="description-mobile">{{ $arabic ? 'اعثر على دوائك في صيدلية قريبة واحجزه للاستلام.' : 'Find medicine in stock nearby and reserve it for pickup.' }}</p>
            <form class="actions" action="{{ route('customer.reserve') }}" method="get" role="search">
                <input type="hidden" name="lang" value="{{ $language }}">
                <input name="search" type="search" dir="auto" aria-label="{{ $arabic ? 'اسم الدواء' : 'Medicine name' }}"
                    placeholder="{{ $arabic ? 'أدخل اسم الدواء' : 'Enter a medicine name' }}" maxlength="150" required>
                <button class="icon primary" type="submit" aria-label="{{ $arabic ? 'ابحث عن دواء' : 'Find medicine' }}"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4.5 4.5"/></svg></button>
                <a class="icon" href="{{ route('customer.prescription', $locale) }}" aria-label="{{ $arabic ? 'اقرأ وصفة طبية' : 'Read Prescription' }}" aria-describedby="prescription-tip"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m4-6h8m-8 3h8m-8 3h5"/></svg></a>
                <div class="tip" id="prescription-tip" hidden>
                    <strong>{{ $arabic ? 'اقرأ وصفة طبية' : 'Read Prescription' }}</strong>
                    {{ $arabic ? 'اقرأ أسماء الأدوية وتركيزاتها من صورة الوصفة.' : 'Read medicine names and strengths from a photo.' }}
                    <button type="button" data-dismiss-tip aria-label="{{ $arabic ? 'إغلاق التنبيه' : 'Dismiss prescription tip' }}">×</button>
                </div>
            </form>
        </div>
        <div class="mobile-art" aria-hidden="true"><canvas width="1672" height="941"></canvas></div>
        <div class="art"><canvas width="1672" height="941" role="img" aria-label="{{ $arabic ? 'مسار من خريطة الهاتف إلى باب صيدلية في عمّان' : 'A route from a phone map to a pharmacy in Amman.' }}"></canvas></div>
    </section>
    <div class="wrap artwork-controls">
        <p class="motion-status" hidden>{{ $arabic ? 'يتم عرض صورة ثابتة بدل الحركة.' : 'Reduced motion is enabled. Showing the still artwork.' }}</p>
        <button id="replay" class="replay" type="button" disabled>{{ $arabic ? 'إعادة تشغيل الحركة' : 'Replay route' }}</button>
    </div>
    <section class="wrap landing-how" aria-labelledby="how-title">
        <h2 id="how-title">{{ $arabic ? 'كيف يعمل موجود؟' : 'How Mawjood works' }}</h2>
        <ol>
            <li><span class="step-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4.5 4.5"/></svg></span><div><h3>{{ $arabic ? 'ابحث عن دوائك' : 'Search for medicine' }}</h3><p>{{ $arabic ? 'أدخل اسم الدواء للعثور على الصيدليات التي يتوفر فيها.' : 'Enter a medicine name to find pharmacies that have it in stock.' }}</p></div></li>
            <li><span class="step-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 9a7 7 0 1 0-14 0c0 5 7 10 7 10s7-5 7-10Z"/><circle cx="12" cy="9" r="2.5"/></svg></span><div><h3>{{ $arabic ? 'اختر صيدلية' : 'Choose a pharmacy' }}</h3><p>{{ $arabic ? 'قارن الأسعار وساعات العمل واختر صيدلية تناسبك.' : 'Compare prices and opening hours to choose a pharmacy that suits you.' }}</p></div></li>
            <li><span class="step-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l2 12H4L6 8Zm3 0V6a3 3 0 0 1 6 0v2m-5 6 1.8 1.8L15 12.5"/></svg></span><div><h3>{{ $arabic ? 'احجز واستلم' : 'Reserve and pick up' }}</h3><p>{{ $arabic ? 'انتظر تأكيد الصيدلية، ثم أبرز رمز الاستلام عند وصولك.' : 'Wait for confirmation, then show your pickup code when you arrive.' }}</p></div></li>
        </ol>
    </section>
    <div class="wrap landing-shortcuts">
        <section class="nearby-preview" aria-labelledby="nearby-title">
            <div class="nearby-copy">
                <h2 id="nearby-title">{{ $arabic ? 'صيدليات بالقرب منك' : 'Pharmacies near you' }}</h2>
                <p>{{ $arabic ? 'استكشف مواقع الصيدليات على الخريطة.' : 'Explore pharmacy locations on the map.' }}</p>
                <a class="landing-action primary" href="{{ route('customer.pharmacies', $locale) }}">{{ $arabic ? 'تصفّح الصيدليات' : 'Browse pharmacies' }}</a>
            </div>
            <div class="nearby-art"><img src="{{ asset('images/customer/map-preview.png') }}" alt="" loading="lazy"></div>
        </section>
        <section class="track-preview" aria-labelledby="track-title">
            <h2 id="track-title">{{ $arabic ? 'تابع حجزك' : 'Track your reservation' }}</h2>
            <p>{{ $arabic ? 'تحقّق من حالة الحجز وآخر موعد للاستلام.' : 'Check your reservation status and pickup deadline.' }}</p>
            <a class="landing-action" href="{{ route('customer.reservations', $locale) }}">{{ $arabic ? 'حجوزاتي' : 'My reservations' }}</a>
        </section>
    </div>
    <section class="pickup-guide wrap" aria-labelledby="pickup-title">
        <h2 id="pickup-title">{{ $arabic ? 'قبل الاستلام' : 'Before you pick up' }}</h2>
        <div class="pickup-questions">
            <details><summary>{{ $arabic ? 'متى يمكنني استلام الدواء؟' : 'When can I pick up my medicine?' }}</summary><p>{{ $arabic ? 'انتظر تأكيد الصيدلية، ثم تحقّق من آخر موعد للاستلام.' : 'Wait for confirmation, then check the pickup deadline on your reservation.' }}</p></details>
            <details><summary>{{ $arabic ? 'ماذا أحضر معي؟' : 'What should I bring?' }}</summary><p>{{ $arabic ? 'أحضر رمز الاستلام، والوصفة أو الهوية الأصلية إذا طُلبت.' : 'Bring your pickup code and your original prescription or ID if requested.' }}</p></details>
            <details><summary>{{ $arabic ? 'كيف أدفع؟' : 'How do I pay?' }}</summary><p>{{ $arabic ? 'ادفع في الصيدلية أو عبر الموقع إذا كان متاحًا لحجزك.' : 'Pay at the pharmacy or online if checkout is available for your reservation.' }}</p></details>
        </div>
    </section>
</main>
<footer class="customer-footer">
    <div class="wrap">
        <div class="customer-footer-grid">
            <div class="customer-footer-brand">
                <a class="customer-brand" href="{{ route('customer.home', $locale) }}"><img src="{{ asset('mawjood-tab.png') }}" width="40" height="40" alt="">{{ $arabic ? 'موجود' : 'Mawjood' }}</a>
                <p>{{ $arabic ? 'اعرف الصيدلية التي يتوفر لديها دواؤك قبل أن تذهب.' : 'Find the pharmacy that has your medicine, before you go.' }}</p>
            </div>
            <nav aria-labelledby="footer-product">
                <h2 id="footer-product">{{ $arabic ? 'الخدمات' : 'Product' }}</h2>
                <a href="{{ route('customer.reserve', $locale) }}">{{ $arabic ? 'البحث عن الأدوية' : 'Search medicines' }}</a>
                <a href="{{ route('owner.portal', $locale) }}">{{ $arabic ? 'للصيدليات' : 'For pharmacies' }}</a>
                <a href="{{ route('owner.portal', $locale) }}">{{ $arabic ? 'تجربة لوحة التحكم' : 'Dashboard demo' }}</a>
            </nav>
            <nav aria-labelledby="footer-company">
                <h2 id="footer-company">{{ $arabic ? 'الشركة' : 'Company' }}</h2>
                <a href="{{ route('customer.about', $locale) }}">{{ $arabic ? 'عن موجود والثقة' : 'About and trust' }}</a>
                <a href="{{ route('customer.about', $locale) }}#privacy">{{ $arabic ? 'الخصوصية' : 'Privacy' }}</a>
                <a href="{{ route('customer.about', $locale) }}#contact">{{ $arabic ? 'تواصل معنا' : 'Contact' }}</a>
            </nav>
            <aside class="customer-footer-notice">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/></svg>
                <p>{{ $arabic ? 'تُقدّم الصيدليات معلومات التوفر وقد تتغير. يرجى التأكد من الصيدلي. لا يبيع موجود الأدوية ولا يصرفها.' : 'Availability is reported by pharmacies and may change. Please confirm with your pharmacist. Mawjood does not sell or dispense medicine.' }}</p>
            </aside>
        </div>
        <p class="customer-footer-copyright">© {{ now()->year }} {{ $arabic ? 'موجود' : 'Mawjood' }}</p>
    </div>
</footer>
</body>
</html>
