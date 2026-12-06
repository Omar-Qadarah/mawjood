@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
    $arabic = $language === 'ar';
    $title = $arabic ? 'عن موجود' : 'About Mawjood';
    $locale = ['lang' => $language];
@endphp
<x-customer.information-layout :language="$language" :title="$title" :section="$title">
    <section class="information-hero">
        <div>
            <h1>{{ $title }}</h1>
            <p>{{ $arabic ? 'يساعدك موجود في العثور على دوائك لدى صيدلية في الأردن وحجزه للاستلام بعد تأكيد الصيدلية.' : 'Mawjood helps you find medicine at a pharmacy in Jordan and reserve it for pickup after the pharmacy confirms.' }}</p>
            <div class="information-actions">
                <a class="information-button" href="{{ route('customer.reserve', $locale) }}">{{ $arabic ? 'ابحث عن دواء' : 'Search medicines' }}</a>
                <a class="information-button secondary" href="{{ route('customer.pharmacies', $locale) }}">{{ $arabic ? 'تصفّح الصيدليات' : 'Browse pharmacies' }}</a>
            </div>
        </div>
        <div class="information-preview">
            <div class="information-panel">
                <img class="information-map-image" src="{{ asset('images/customer/map-preview.png') }}" alt="">
                <h2>{{ $arabic ? 'خطّط لزيارة الصيدلية' : 'Plan your pharmacy visit' }}</h2>
                <p>{{ $arabic ? 'تحقّق من الموقع وساعات العمل والتوفر قبل أن تذهب.' : 'Check the location, opening hours, and reported availability before you go.' }}</p>
            </div>
        </div>
    </section>
    <section class="information-section" aria-labelledby="about-trust">
        <h2 id="about-trust">{{ $arabic ? 'التوفر والخصوصية' : 'Availability and privacy' }}</h2>
        <div class="information-cards information-cards-three">
            <article class="information-panel">
                <h3>{{ $arabic ? 'توفر الأدوية' : 'Medicine availability' }}</h3>
                <p>{{ $arabic ? 'تُبلّغ الصيدليات عن التوفر، وقد يتغيّر قبل الاستلام. أكّد التفاصيل مع الصيدلية.' : 'Pharmacies report their stock. Availability can change, so confirm details with the pharmacy.' }}</p>
            </article>
            <article class="information-panel" id="privacy">
                <h3>{{ $arabic ? 'الخصوصية' : 'Privacy' }}</h3>
                <p>{{ $arabic ? 'يستخدم البحث القريب موقع عنوانك المحفوظ لحساب المسافة إلى الصيدليات.' : 'Nearby search uses your saved address to calculate the distance to pharmacies.' }}</p>
            </article>
            <article class="information-panel" id="contact">
                <h3>{{ $arabic ? 'تواصل مع صيدلية' : 'Contact a pharmacy' }}</h3>
                <p>{{ $arabic ? 'تجد وسائل الاتصال والاتجاهات في صفحة الصيدلية.' : 'Find contact details and directions on each pharmacy’s profile.' }}</p>
                <a class="information-link" href="{{ route('customer.pharmacies', $locale) }}">{{ $arabic ? 'افتح دليل الصيدليات' : 'Open the pharmacy directory' }}</a>
            </article>
        </div>
    </section>
    <section class="information-panel information-split information-enquiry">
        <div><h2>{{ $arabic ? 'هل تدير صيدلية؟' : 'Do you run a pharmacy?' }}</h2>
        <p>{{ $arabic ? 'تعرّف على طريقة إدراج صيدليتك وإدارة المخزون والحجوزات.' : 'See how to list your pharmacy and manage stock and pickup requests.' }}</p></div>
        <div class="information-actions"><a class="information-button" href="{{ route('customer.for-pharmacies', $locale) }}">{{ $arabic ? 'للصيدليات' : 'For pharmacies' }}</a></div>
    </section>
</x-customer.information-layout>
