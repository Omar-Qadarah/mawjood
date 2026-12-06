import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CopyableValue, Icon, Notice } from '../admin/ui';
import { formatWeeklyHours } from '../pharmacyHours';
import { listPharmacyMedicines } from '../services/pharmacyDirectory';
import { hasMapCoordinates, pharmacyDirectionsUrl } from './medicine-map-location';
import { reservationSelectionUrl } from './reservationSelection';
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
    insurers: 'التأمين المقبول', none: 'غير مدرج', filters: 'فلاتر الأدوية', clear: 'مسح الكل',
    search: 'ابحث باسم الدواء', dispensing: 'الوصفة الطبية', all: 'جميع الأدوية', prescription: 'يتطلب وصفة طبية',
    other: 'أدوية أخرى', apply: 'تطبيق الفلاتر', stock: 'الأدوية المتوفرة', loading: 'جارٍ تحميل الأدوية…',
    empty: 'لا توجد أدوية متوفرة مطابقة.', error: 'تعذّر تحميل الأدوية. يرجى المحاولة مرة أخرى.',
    pack: 'لكل عبوة', reserve: 'احجز للاستلام', pages: 'صفحات أدوية الصيدلية', previous: 'السابق',
    next: 'التالي', page: (number, total) => `صفحة ${number} من ${total}`,
} : {
    back: 'Browse pharmacies', hours: 'Weekly opening hours', noHours: 'Hours are unavailable.',
    sample: 'Sample opening hours · Demo only', location: 'Location', directions: 'Directions',
    mapLabel: 'Pharmacy location map', mapLoading: 'Loading map…', mapUnavailable: 'The map is currently unavailable.',
    closeDetails: 'Close pharmacy details', contact: 'Pharmacy details', copyPhone: 'Copy phone number',
    call: 'Call pharmacy', noPhone: 'Phone contact is unavailable.', jfda: 'JFDA pharmacy number',
    insurers: 'Accepted insurers', none: 'None listed', filters: 'Medicine filters', clear: 'Clear all',
    search: 'Search by medicine name', dispensing: 'Prescription status', all: 'All medicines',
    prescription: 'Prescription required', other: 'Other medicines', apply: 'Apply filters', stock: 'Medicines in stock',
    loading: 'Loading medicines…', empty: 'No matching medicines in stock.',
    error: 'Could not load medicines. Please try again.', pack: 'per package', reserve: 'Reserve for pickup',
    pages: 'Pharmacy medicine pages', previous: 'Previous', next: 'Next', page: (number, total) => `Page ${number} of ${total}`,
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
const defaultFilters = { search: '', dispensing: '', page: 1 };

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

function MedicineFilters({ onApply }) {
    const [search, setSearch] = useState('');
    const [dispensing, setDispensing] = useState('');

    return <aside className="medicine-filter-sidebar pharmacy-profile-sidebar" aria-label={words.filters}>
        <form className="medicine-sidebar-controls medicine-filters" onSubmit={event => {
            event.preventDefault();
            onApply({ search: search.trim(), dispensing, page: 1 });
            document.getElementById('pharmacy-medicines').focus();
        }}>
            <div className="medicine-filter-heading">
                <h2>{words.filters}</h2>
                <button type="button" className="text-button" onClick={() => {
                    setSearch('');
                    setDispensing('');
                    onApply(defaultFilters);
                }}>{words.clear}</button>
            </div>
            <div className="medicine-filter-fields">
                <label><span>{words.search}</span>
                    <input value={search} onChange={event => setSearch(event.target.value)} dir="auto" type="search" maxLength={100} />
                </label>
                <label><span>{words.dispensing}</span><select value={dispensing} onChange={event => setDispensing(event.target.value)}>
                    <option value="">{words.all}</option>
                    <option value="prescription">{words.prescription}</option>
                    <option value="other">{words.other}</option>
                </select></label>
            </div>
            <button className="button primary" type="submit">{words.apply}</button>
        </form>
    </aside>;
}

function MedicineCatalog({ filters, setFilters }) {
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        const request = new AbortController();
        setBusy(true);
        setError(false);
        listPharmacyMedicines(root.dataset.medicineUrl, filters, request.signal)
            .then(data => { if (!request.signal.aborted) setResult(data); })
            .catch(() => { if (!request.signal.aborted) { setResult(null); setError(true); } })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [filters]);

    return <section className="pharmacy-profile-panel pharmacy-profile-catalog" aria-labelledby="pharmacy-medicines" aria-busy={busy}>
        <h2 id="pharmacy-medicines" tabIndex={-1}>{words.stock}</h2>
        <Notice error>{error && words.error}</Notice>
        {busy ? <p role="status">{words.loading}</p> : result?.data.length === 0 ? <p role="status">{words.empty}</p>
            : result && <ul className="pharmacy-medicine-cards">
                {result.data.map(({ id, medicine, selling_price, currency }) => {
                    const name = arabic ? medicine.name_ar || medicine.name_en : medicine.name_en;
                    return <li key={id}>
                        <h3><bdi>{name}</bdi></h3>
                        <p><bdi>{[medicine.strength_text, medicine.dosage_form].filter(Boolean).join(' · ')}</bdi></p>
                        <p><bdi>{Number(medicine.pack_size)} {medicine.pack_unit}</bdi> {words.pack}</p>
                        {medicine.dispensing_class === 'prescription' && <small>{words.prescription}</small>}
                        <strong><bdi>{selling_price} {currency}</bdi></strong>
                        <a className="button primary" href={reservationSelectionUrl({ pharmacy: profile.id, listing: id, lang: language })}
                            aria-label={words.reserve + ' · ' + name}>{words.reserve}</a>
                    </li>;
                })}
            </ul>}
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
    const [filters, setFilters] = useState(defaultFilters);
    return <main className="medicine-results pharmacy-profile">
        <ProfileHero />
        <PharmacyInformation />
        <MedicineFilters onApply={setFilters} />
        <MedicineCatalog filters={filters} setFilters={setFilters} />
    </main>;
}

createRoot(root).render(<PharmacyProfile />);
