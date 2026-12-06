@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
    $arabic = $language === 'ar';
    $title = $arabic ? 'للصيدليات' : 'For pharmacies';
    $benefits = $arabic ? [
        ['عرض التوفر', 'ساعد المرضى على معرفة الأدوية المتوفرة قبل زيارة الصيدلية.'],
        ['إدارة ملف الصيدلية', 'اعرض موقع الصيدلية وساعات العمل ووسائل الاتصال في صفحة واحدة.'],
        ['متابعة الحجوزات', 'راجع طلبات الاستلام وأكّدها من لوحة الصيدلية.'],
        ['الوصول إلى المرضى القريبين', 'سهّل على المرضى العثور على صيدليتك ومعرفة كيفية الوصول إليها.'],
    ] : [
        ['Show availability', 'Help patients check which medicines are available before visiting.'],
        ['Manage your profile', 'Keep your location, opening hours, and contact details in one place.'],
        ['Review reservations', 'Review and confirm pickup requests from your pharmacy dashboard.'],
        ['Reach nearby patients', 'Help people find your pharmacy and get directions.'],
    ];
    $steps = $arabic ? [
        ['قدّم طلب تسجيل', 'أضف بيانات صيدليتك ورقم الترخيص وموقعها للمراجعة.'],
        ['أضف قائمة الأدوية', 'اختر الأدوية التي تريد عرضها وحدّث المخزون.'],
        ['تابع طلبات الاستلام', 'راجع الحجوزات وحافظ على تحديث ساعات العمل والتوفر.'],
    ] : [
        ['Submit a pharmacy application', 'Enter your pharmacy details, license number, and location for review.'],
        ['Add your medicine list', 'Choose which packages to list and update their stock.'],
        ['Manage pickup requests', 'Review reservations and keep hours and availability current.'],
    ];
@endphp
<x-customer.information-layout :language="$language" :title="$title" :section="$title">
    <section class="information-hero">
        <div>
            <h1>{{ $arabic ? 'ساعد مرضاك في العثور على أدويتهم' : 'Help your patients find the medicine they need' }}</h1>
            <p>{{ $arabic ? 'اعرض الأدوية المتوفرة وساعات العمل، واستقبل طلبات الحجز للاستلام عبر موجود.' : 'Share your pharmacy’s medicine availability and opening hours, and manage pickup requests through Mawjood.' }}</p>
            <div class="information-actions">
                <a class="information-button" href="#enquiry">{{ $arabic ? 'انضم إلى موجود' : 'Join Mawjood' }}</a>
                <a class="information-button secondary" href="#how-it-works">{{ $arabic ? 'كيف يعمل؟' : 'See how it works' }}</a>
            </div>
        </div>
        <div class="information-preview">
            <div class="information-panel">
                <h2>{{ $arabic ? 'معاينة لوحة الصيدلية' : 'Pharmacy dashboard preview' }}</h2>
                <p>{{ $arabic ? 'بيانات توضيحية' : 'Sample inventory' }}</p>
                <ul class="information-inventory">
                    @foreach (['Paracetamol 500 mg', 'Cetirizine 10 mg', 'Vitamin C 500 mg'] as $medicine)
                        <li><bdi>{{ $medicine }}</bdi><span class="{{ $loop->last ? 'low' : '' }}">
                            {{ $loop->last ? ($arabic ? 'كمية محدودة' : 'Low stock') : ($arabic ? 'متوفر' : 'In stock') }}
                        </span></li>
                    @endforeach
                </ul>
                <a class="information-link" href="{{ route('owner.portal', ['lang' => $language]) }}">{{ $arabic ? 'افتح لوحة الصيدلية' : 'Open pharmacy dashboard' }} <span aria-hidden="true">›</span></a>
            </div>
        </div>
    </section>
    <section class="information-section" aria-labelledby="pharmacy-benefits">
        <h2 id="pharmacy-benefits">{{ $arabic ? 'سهّل العثور على صيدليتك' : 'Make your pharmacy easier to find' }}</h2>
        <div class="information-cards">
            @foreach ($benefits as [$heading, $detail])
                <article class="information-panel"><h3>{{ $heading }}</h3><p>{{ $detail }}</p></article>
            @endforeach
        </div>
    </section>
    <section class="information-section information-split" id="how-it-works">
        <div>
            <h2>{{ $arabic ? 'كيف تبدأ؟' : 'How to get started' }}</h2>
            <ol class="information-steps">
                @foreach ($steps as [$heading, $detail])
                    <li><h3>{{ $heading }}</h3><p>{{ $detail }}</p></li>
                @endforeach
            </ol>
        </div>
        <article class="information-panel">
            <img class="information-map-image" src="{{ asset('images/customer/map-preview.png') }}" loading="lazy" alt="">
            <h3>{{ $arabic ? 'صفحة لصيدليتك' : 'Your pharmacy’s public profile' }}</h3>
            <p>{{ $arabic ? 'يمكن للمرضى الاطلاع على العنوان وساعات العمل والأدوية المدرجة.' : 'Patients can see your address, opening hours, and listed medicines.' }}</p>
            <a class="information-link" href="{{ route('customer.pharmacies', ['lang' => $language]) }}">{{ $arabic ? 'تصفّح دليل الصيدليات' : 'Browse the pharmacy directory' }}</a>
        </article>
    </section>
    <section class="information-panel information-split information-enquiry" id="enquiry" aria-labelledby="enquiry-heading">
        <div>
            <h2 id="enquiry-heading">{{ $arabic ? 'هل ترغب في الانضمام إلى موجود؟' : 'Interested in joining Mawjood?' }}</h2>
            <p>{{ $arabic ? 'جهّز تفاصيل صيدليتك في مسودة يمكنك مراجعتها ومشاركتها.' : 'Prepare your pharmacy details in an email draft you can review and share.' }}</p>
        </div>
        <form data-pharmacy-enquiry data-subject="{{ $arabic ? 'استفسار عن تسجيل صيدلية في موجود' : 'Mawjood pharmacy enquiry' }}">
            <label>{{ $arabic ? 'اسم مسؤول التواصل' : 'Contact person' }}<input required maxlength="100" autocomplete="name"></label>
            <label>{{ $arabic ? 'اسم الصيدلية' : 'Pharmacy name' }}<input required maxlength="100" autocomplete="organization"></label>
            <div class="information-form-row">
                <label>{{ $arabic ? 'رقم الهاتف' : 'Phone number' }}<input type="tel" required maxlength="24" autocomplete="tel" dir="ltr"></label>
                <label>{{ $arabic ? 'المدينة' : 'City' }}<input required maxlength="100" autocomplete="address-level2"></label>
            </div>
            <label>{{ $arabic ? 'البريد الإلكتروني للعمل (اختياري)' : 'Work email (optional)' }}<input type="email" maxlength="190" autocomplete="email" dir="ltr"></label>
            <button class="information-button" type="submit">{{ $arabic ? 'جهّز المسودة' : 'Prepare enquiry' }}</button>
            <div data-enquiry-draft hidden>
                <label>{{ $arabic ? 'مسودة الاستفسار' : 'Enquiry draft' }}<textarea readonly rows="6"></textarea></label>
                <a class="information-link" href="mailto:">{{ $arabic ? 'افتح في تطبيق البريد' : 'Open in your email app' }}</a>
            </div>
        </form>
    </section>
</x-customer.information-layout>
