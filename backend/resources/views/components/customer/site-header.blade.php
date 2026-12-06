@php
    $arabic = $language === 'ar';
    $locale = ['lang' => $language];
    $alternate = request()->fullUrlWithQuery(['lang' => $arabic ? 'en' : 'ar']);
    $links = [
        'customer.home' => $arabic ? 'الرئيسية' : 'Home',
        'customer.reserve' => $arabic ? 'الأدوية' : 'Medicines',
        'customer.pharmacies' => $arabic ? 'الصيدليات' : 'Pharmacies',
        'customer.for-pharmacies' => $arabic ? 'للصيدليات' : 'For pharmacies',
        'customer.about' => $arabic ? 'عن موجود' : 'About',
    ];
    $accountLinks = match ($role) {
        'admin' => ['admin.pharmacies' => $arabic ? 'لوحة الإدارة' : 'Admin dashboard'],
        'owner' => ['owner.portal' => $arabic ? 'لوحة الصيدلية' : 'Pharmacy dashboard'],
        'customer' => [
            'customer.profile' => $arabic ? 'ملفي الشخصي' : 'My profile',
            'customer.reservations' => $arabic ? 'حجوزاتي' : 'My reservations',
        ],
        default => [],
    };
    $accountLabel = $arabic ? 'الحساب' : 'Account';
    $signIn = $arabic ? 'تسجيل الدخول' : 'Sign in';
@endphp
<header class="customer-header" lang="{{ $language }}" dir="{{ $arabic ? 'rtl' : 'ltr' }}">
    <div class="customer-header-inner">
        <a class="customer-brand" href="{{ route('customer.home', $locale) }}">
            <img src="{{ Vite::asset('resources/js/admin/mawjood-logo.png') }}" width="35" height="35" alt="">
            <span>{{ $arabic ? 'موجود' : 'Mawjood' }}</span>
        </a>
        <nav class="customer-desktop-nav" aria-label="{{ $arabic ? 'القائمة الرئيسية' : 'Main navigation' }}">
            @foreach ($links as $route => $label)
                <a href="{{ route($route, $locale) }}" @if (request()->routeIs($route)) aria-current="page" @endif>{{ $label }}</a>
            @endforeach
        </nav>
        <div class="customer-header-actions">
            <a class="customer-icon-button" data-customer-language href="{{ $alternate }}" aria-label="{{ $arabic ? 'Switch to English' : 'التبديل إلى العربية' }}"
                title="{{ $arabic ? 'Switch to English' : 'التبديل إلى العربية' }}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 8 6 6M4 14l6-6 2-4M2 5h12M7 2h1m5 19 5-11 5 11m-8-4h6"/></svg>
            </a>
            <details class="customer-mobile-menu" name="customer-header-menu">
                <summary class="customer-icon-button" aria-label="{{ $arabic ? 'القائمة الرئيسية' : 'Main menu' }}">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
                </summary>
                <nav aria-label="{{ $arabic ? 'القائمة الرئيسية' : 'Main navigation' }}">
                    @foreach ($links as $route => $label)
                        <a href="{{ route($route, $locale) }}" @if (request()->routeIs($route)) aria-current="page" @endif>{{ $label }}</a>
                    @endforeach
                </nav>
            </details>
            @if ($role)
                <details class="customer-account-menu" name="customer-header-menu">
                    <summary class="customer-avatar-button" aria-label="{{ $accountLabel }}" title="{{ $accountLabel }}">
                        <img data-account-avatar @if ($avatarUrl) src="{{ $avatarUrl }}" @else hidden @endif width="40" height="40" alt="">
                        @if ($initials)
                            <span data-account-avatar-fallback @if ($avatarUrl) hidden @endif aria-hidden="true">{{ $initials }}</span>
                        @else
                            <svg data-account-avatar-fallback @if ($avatarUrl) hidden @endif viewBox="0 0 24 24" aria-hidden="true">
                                <circle cx="12" cy="7.5" r="4"/><path d="M4 21a8 8 0 0 1 16 0Z"/>
                            </svg>
                        @endif
                    </summary>
                    <nav aria-label="{{ $accountLabel }}">
                        <p class="customer-account-name" dir="auto">{{ $accountName }}</p>
                        @foreach ($accountLinks as $route => $label)
                            <a href="{{ route($route, $locale) }}">{{ $label }}</a>
                        @endforeach
                        <form class="customer-account-sign-out" method="post" action="{{ route('logout', $locale) }}">
                            @csrf
                            <button type="submit">{{ $arabic ? 'تسجيل الخروج' : 'Sign out' }}</button>
                        </form>
                    </nav>
                </details>
            @else
                <a class="customer-avatar-button" href="{{ route('login') }}" aria-label="{{ $signIn }}" title="{{ $signIn }}">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.5" r="4"/><path d="M4 21a8 8 0 0 1 16 0Z"/></svg>
                </a>
            @endif
        </div>
    </div>
</header>
