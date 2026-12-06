@props(['language'])

@php
    $arabic = $language === 'ar';
    $locale = ['lang' => $language];
@endphp
<footer class="customer-footer">
    <div class="customer-footer-inner">
        <div class="customer-footer-grid">
            <div class="customer-footer-brand">
                <a class="customer-brand" href="{{ route('customer.home', $locale) }}"><img src="{{ Vite::asset('resources/js/admin/mawjood-logo.png') }}" width="40" height="40" alt="">{{ $arabic ? 'موجود' : 'Mawjood' }}</a>
                <p>{{ $arabic ? 'اعرف الصيدلية التي يتوفر لديها دواؤك قبل أن تذهب.' : 'Find the pharmacy that has your medicine, before you go.' }}</p>
            </div>
            <nav aria-labelledby="footer-product">
                <h2 id="footer-product">{{ $arabic ? 'الخدمات' : 'Product' }}</h2>
                <a href="{{ route('customer.reserve', $locale) }}">{{ $arabic ? 'البحث عن الأدوية' : 'Search medicines' }}</a>
                <a href="{{ route('customer.for-pharmacies', $locale) }}">{{ $arabic ? 'للصيدليات' : 'For pharmacies' }}</a>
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
