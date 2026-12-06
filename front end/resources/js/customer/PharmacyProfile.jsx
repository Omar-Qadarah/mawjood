import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CopyableValue, Icon, Notice } from '../admin/ui';
import { formatWeeklyHours } from '../pharmacyHours';
import { listPharmacyMedicines } from '../services/pharmacyDirectory';
import { hasMapCoordinates, pharmacyDirectionsUrl } from './medicine-map-location';
import { reservationSelectionUrl } from './reservationSelection';
import CatalogCard from './CatalogCard';
import SmartMedicineSearch from './SmartMedicineSearch';
import '../admin/admin.css';
import './reservation.css';
import './site.css';
import './medicine-results.css';
import './pharmacy-profile.css';

const PharmacyMap = lazy(() => import('./MedicineSearchMap'));
const root = document.querySelector('#mawjood-pharmacy-profile');
const profile = JSON.parse(root.dataset.profile);
const language = document.documentElement.lang;
const arabic = language === 'ar';
const words = arabic ? {
    back: 'تصفّح الصيدليات', hours: 'ساعات العمل الأسبوعية', noHours: 'ساعات العمل غير متوفرة.',
    sample: 'ساعات عمل تقديرية · للعرض التجريبي فقط', location: 'الموقع', directions: 'الاتجاهات',
    mapLabel: 'خريطة موقع الصيدلية', mapLoading: 'جارٍ تحميل الخريطة…', mapUnavailable: 'الخريطة غير متاحة حاليًا.',
    closeDetails: 'إغلاق تفاصيل الصيدلية', contact: 'معلومات الصيدلية', copyPhone: 'نسخ رقم الهاتف',
    call: 'اتصل بالصيدلية', noPhone: 'رقم الهاتف غير متوفر.', jfda: 'رقم الصيدلية لدى الغذاء والدواء',
    insurers: 'التأمين المقبول', none: 'غير مدرج', clear: 'مسح البحث', search: 'ابحث باسم الدواء',
    find: 'بحث', scan: 'اقرأ وصفة طبية', catalog: 'أدوية الصيدلية', loading: 'جارٍ تحميل الأدوية…',
    empty: 'لم تُدرج هذه الصيدلية أي أدوية.', noMatches: 'لا توجد أدوية مطابقة في هذه الصيدلية.',
    error: 'تعذّر تحميل الأدوية. يرجى المحاولة مرة أخرى.',
    reserve: 'احجز للاستلام', findPharmacies: 'اعثر على الصيدليات', price: 'السعر في هذه الصيدلية',
    details: 'تفاصيل الدواء', showPhoto: 'عرض صورة الدواء', form: 'الشكل الدوائي', strength: 'التركيز', package: 'حجم العبوة',
    correction: 'نعرض نتائج البحث عن', pages: 'صفحات الأدوية', previous: 'السابق',
    next: 'التالي', page: (number, total) => `صفحة ${number} من ${total}`,
} : {
    back: 'Browse pharmacies', hours: 'Weekly opening hours', noHours: 'Hours are unavailable.',
    sample: 'Sample opening hours · Demo only', location: 'Location', directions: 'Directions',
    mapLabel: 'Pharmacy location map', mapLoading: 'Loading map…', mapUnavailable: 'The map is currently unavailable.',
    closeDetails: 'Close pharmacy details', contact: 'Pharmacy details', copyPhone: 'Copy phone number',
    call: 'Call pharmacy', noPhone: 'Phone contact is unavailable.', jfda: 'JFDA pharmacy number',
    insurers: 'Accepted insurers', none: 'None listed', clear: 'Clear search', search: 'Search by medicine name',
    find: 'Search', scan: 'Read prescription', catalog: 'Medicines at this pharmacy', loading: 'Loading medicines…',
    empty: 'This pharmacy has no medicines listed.', noMatches: 'No matching medicines at this pharmacy.',
    error: 'Could not load medicines. Please try again.',
    reserve: 'Reserve for pickup', findPharmacies: 'Find pharmacies', price: 'Price at this pharmacy',
    details: 'Medicine details', showPhoto: 'Show medicine photo', form: 'Dosage form', strength: 'Strength', package: 'Pack size',
    correction: 'Showing results for', pages: 'Medicine pages', previous: 'Previous', next: 'Next',
    page: (number, total) => `Page ${number} of ${total}`,
};

const hours = formatWeeklyHours(profile.openingHours, arabic ? {
    days: { sunday: 'الأحد', monday: 'الاثنين', tuesday: 'الثلاثاء', wednesday: 'الأربعاء',
        thursday: 'الخميس', friday: 'الجمعة', saturday: 'السبت' },
    allDay: 'مفتوح على مدار الساعة', closed: 'مغلق',
} : undefined);
const mapLocation = [{
    id: profile.id, name_en: profile.name, city: profile.city, address: profile.address, coordinates: profile.coordinates,
    photo_url: profile.photoUrl, profile_url: '#pharmacy-name', distance_km: null, open_now: null,
}].filter(hasMapCoordinates);
const directions = pharmacyDirectionsUrl(mapLocation[0] ?? { name_en: profile.name, address: profile.address, city: profile.city });
const mapName = pharmacy => pharmacy.name_en;

function ProfileHero() {
    const [avatar, setAvatar] = useState(profile.photoUrl);
    const [cover, setCover] = useState(profile.coverUrl);
    const initials = profile.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();

    return <div className="pharmacy-profile-intro">
        <a className="pharmacy-profile-back" href={root.dataset.directoryUrl}>
            <Icon name="arrow" size={16} />{words.back}
        </a>
        <section className="pharmacy-profile-panel pharmacy-profile-hero" aria-labelledby="pharmacy-name">
            <div className="pharmacy-profile-cover">
                {cover && <img src={cover} alt="" onError={() => setCover(null)} />}
            </div>
            <div className="pharmacy-profile-identity">
                <div className="pharmacy-profile-avatar" aria-hidden="true">
                    {initials}
                    {avatar && <img src={avatar} alt="" style={profile.photoPosition ? { objectPosition: profile.photoPosition } : undefined}
                        onError={() => setAvatar(null)} />}
                </div>
                <h1 id="pharmacy-name"><bdi>{profile.name}</bdi></h1>
                <p><Icon name="location" size={17} /><bdi>{profile.city}</bdi></p>
            </div>
        </section>
    </div>;
}

function PharmacyInformation() {
    const [mapUnavailable, setMapUnavailable] = useState(false);
    const markMapUnavailable = useCallback(() => setMapUnavailable(true), []);
    return <div className="pharmacy-profile-information">
        <section className="pharmacy-profile-panel pharmacy-profile-hours" aria-labelledby="pharmacy-hours">
            <h2 id="pharmacy-hours">{words.hours}</h2>
            {profile.sampleOpeningHours && <p className="pharmacy-hours-note" role="note">{words.sample}</p>}
            {hours ? <ul className="pharmacy-weekly-hours">
                {hours.split('\n').map((line, index) => {
                    const [day, times] = line.split(' · ', 2);
                    return <li key={index}><bdi>{day}</bdi><bdi>{times}</bdi></li>;
                })}
            </ul> : <p>{words.noHours}</p>}
        </section>
        <section className="pharmacy-profile-panel pharmacy-profile-location" aria-labelledby="pharmacy-location">
            <div className="pharmacy-location-header">
                <div><h2 id="pharmacy-location">{words.location}</h2><p><bdi>{profile.address}</bdi></p></div>
                <a className="button secondary" href={directions} target="_blank" rel="noopener noreferrer">
                    <Icon name="location" size={16} />{words.directions}
                </a>
            </div>
            {mapUnavailable || !mapLocation.length ? <p role="status">{words.mapUnavailable}</p> :
                <Suspense fallback={<p role="status">{words.mapLoading}</p>}>
                    <PharmacyMap pharmacies={mapLocation} words={words} localizedName={mapName} onUnavailable={markMapUnavailable} fitAll />
                </Suspense>}
        </section>
        <section className="pharmacy-profile-panel pharmacy-profile-contact" aria-labelledby="pharmacy-contact">
            <h2 id="pharmacy-contact">{words.contact}</h2>
            {profile.phone ? <div className="customer-reservation-links pharmacy-profile-call">
                <span dir="ltr"><CopyableValue value={profile.phone} copyLabel={words.copyPhone} /></span>
                <a className="button secondary" href={'tel:' + profile.phone}>{words.call}</a>
            </div> : <p>{words.noPhone}</p>}
            <dl>
                {profile.jfdaNumber && <div><dt>{words.jfda}</dt><dd>{profile.jfdaNumber}</dd></div>}
                <div><dt>{words.insurers}</dt><dd>{profile.insurers.join(' · ') || words.none}</dd></div>
            </dl>
        </section>
    </div>;
}

function MedicineCatalog() {
    const searchInput = useRef(null);
    const [input, setInput] = useState('');
    const [filters, setFilters] = useState({ search: '', page: 1 });
    const [corrected, setCorrected] = useState(false);
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        const request = new AbortController();
        setBusy(true);
        setError(false);
        listPharmacyMedicines(root.dataset.medicineUrl, { ...filters, catalog: 1 }, request.signal)
            .then(data => { if (!request.signal.aborted) setResult(data); })
            .catch(() => { if (!request.signal.aborted) { setResult(null); setError(true); } })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [filters]);

    function search(term, changed = false) {
        setInput(term);
        setCorrected(changed);
        setFilters({ search: term, page: 1 });
    }

    return <section className="pharmacy-profile-panel pharmacy-profile-catalog" aria-labelledby="pharmacy-medicines">
        <h2 id="pharmacy-medicines">{words.catalog}</h2>
        <div className="medicine-search-controls pharmacy-catalog-search">
            <form className="medicine-search-field" role="search" onSubmit={event => {
                event.preventDefault();
                search(input.trim());
            }}>
                <div className="pharmacy-catalog-input">
                    <input ref={searchInput} type="search" value={input} dir="auto" maxLength={150}
                        onChange={event => setInput(event.target.value)} aria-label={words.search} placeholder={words.search} />
                    <a className="pharmacy-prescription-link" href={root.dataset.prescriptionUrl} aria-label={words.scan} title={words.scan}>
                        <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7">
                            <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m4-6h8m-8 3h8m-8 3h5" />
                        </svg>
                    </a>
                </div>
                <button type="submit" className="button primary medicine-search-submit" aria-label={words.find}><Icon name="search" /></button>
            </form>
            <SmartMedicineSearch getInput={() => searchInput.current} onSearch={search} />
        </div>
        {filters.search && <div className="pharmacy-catalog-feedback">
            {corrected && <p role="status">{words.correction} <bdi>{filters.search}</bdi></p>}
            <button type="button" className="text-button" onClick={() => search('')}>{words.clear}</button>
        </div>}
        <div aria-busy={busy}>
            <Notice error>{error && words.error}</Notice>
            {busy ? <p role="status">{words.loading}</p> : result?.data.length === 0 ? <p role="status">{filters.search ? words.noMatches : words.empty}</p>
                : result && <div className="medicine-catalog-grid">
                    {result.data.map(medicine => {
                        const available = medicine.listing_id !== null;
                        const href = available
                            ? reservationSelectionUrl({ pharmacy: profile.id, listing: medicine.listing_id, lang: language })
                            : root.dataset.searchUrl + '?' + new URLSearchParams({ medicine_id: medicine.id, lang: language, radius: 'all', in_stock: '1' });
                        return <CatalogCard key={medicine.id} medicine={medicine} words={words} href={href}
                            actionLabel={available ? words.reserve : words.findPharmacies}
                            extraDetails={available ? [[words.price, `${medicine.selling_price} ${medicine.currency}`]] : []} />;
                    })}
                </div>}
        </div>
        {!busy && result?.meta.last_page > 1 && <nav className="customer-list-pagination" aria-label={words.pages}>
            <button className="button secondary" type="button" disabled={filters.page === 1}
                onClick={() => setFilters(current => ({ ...current, page: current.page - 1 }))}>{words.previous}</button>
            <span>{words.page(filters.page, result.meta.last_page)}</span>
            <button className="button secondary" type="button" disabled={filters.page >= result.meta.last_page}
                onClick={() => setFilters(current => ({ ...current, page: current.page + 1 }))}>{words.next}</button>
        </nav>}
    </section>;
}

function PharmacyProfile() {
    return <main className="medicine-results pharmacy-profile">
        <ProfileHero />
        <PharmacyInformation />
        <MedicineCatalog />
    </main>;
}

createRoot(root).render(<PharmacyProfile />);
