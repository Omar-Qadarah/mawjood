@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
    $arabic = $language === 'ar';
    $languageParameters = ['lang' => $language];
    $alternate = request()->fullUrlWithQuery(['lang' => $arabic ? 'en' : 'ar']);
    $links = [
        [route('customer.home', $languageParameters), $arabic ? 'الرئيسية' : 'Home'],
        [route('customer.reserve', $languageParameters), $arabic ? 'الأدوية' : 'Medicines'],
        [route('customer.pharmacies', $languageParameters), $arabic ? 'الصيدليات' : 'Pharmacies'],
        [route('customer.about', $languageParameters), $arabic ? 'عن موجود' : 'About'],
    ];
    $accountLinks = [
        [route('customer.reservations', $languageParameters), $arabic ? 'حجوزاتي' : 'My reservations'],
        request()->user()
            ? [route('customer.profile', $languageParameters), $arabic ? 'ملفي الشخصي' : 'My profile']
            : [route('login'), $arabic ? 'تسجيل الدخول' : 'Sign in'],
    ];
@endphp
<header class="customer-header" lang="{{ $language }}" dir="{{ $arabic ? 'rtl' : 'ltr' }}">
    <div class="customer-header-inner">
        <a class="customer-brand" href="{{ route('customer.home', $languageParameters) }}">
            <img src="{{ Vite::asset('resources/js/admin/mawjood-logo.png') }}" width="35" height="35" alt="">
            <span>{{ $arabic ? 'موجود' : 'Mawjood' }}</span>
        </a>
        <nav class="customer-desktop-nav" aria-label="{{ $arabic ? 'القائمة الرئيسية' : 'Main navigation' }}">
            @foreach ($links as [$url, $label])
                <a href="{{ $url }}">{{ $label }}</a>
            @endforeach
        </nav>
        <div class="customer-header-actions">
            <nav class="customer-desktop-nav customer-account-nav" aria-label="{{ $arabic ? 'الحساب' : 'Account' }}">
                @foreach ($accountLinks as [$url, $label])
                    <a href="{{ $url }}">{{ $label }}</a>
                @endforeach
            </nav>
            <a class="customer-icon-button" data-customer-language href="{{ $alternate }}" aria-label="{{ $arabic ? 'Switch to English' : 'التبديل إلى العربية' }}"
                title="{{ $arabic ? 'Switch to English' : 'التبديل إلى العربية' }}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 8 6 6M4 14l6-6 2-4M2 5h12M7 2h1m5 19 5-11 5 11m-8-4h6"/></svg>
            </a>
            <details class="customer-mobile-menu">
                <summary class="customer-icon-button" aria-label="{{ $arabic ? 'القائمة الرئيسية' : 'Main menu' }}">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
                </summary>
                <nav aria-label="{{ $arabic ? 'القائمة الرئيسية' : 'Main navigation' }}">
                    @foreach ([...$links, ...$accountLinks] as [$url, $label])
                        <a href="{{ $url }}">{{ $label }}</a>
                    @endforeach
                </nav>
            </details>
        </div>
    </div>
</header>
