import { laravelSettings } from '../services/laravel.js';
import { useRef, useState } from 'react';
import { Field } from '../admin/ui';
import PharmacyAvatar from './PharmacyAvatar.jsx';
import PublicImage from './PublicImage.jsx';
import CustomerIcon from './CustomerIcon.jsx';

function packageLabel({ medicine, selling_price, currency }, arabic) {
    const name = arabic ? medicine.name_ar || medicine.name_en : medicine.name_en;
    return [name, medicine.strength_text, `${medicine.pack_size} ${medicine.pack_unit}`, `${selling_price} ${currency}`]
        .filter(Boolean).join(' · ');
}

export function PharmacyMatch({ match, partial, busy, onChoose, arabic, compact = false }) {
    const [selectedIds, setSelectedIds] = useState(() => match.items.map(item => item.selected_listing_id));
    const { pharmacy, items } = match;
    const name = arabic ? pharmacy.name_ar || pharmacy.name_en : pharmacy.name_en;
    const photo = items.find(item => item.packages.length)?.packages[0].pharmacy?.photo_url;
    const selectedPackages = items.map((item, index) => item.packages.find(listing => listing.id === selectedIds[index]));
    const quantities = items.map((item, index) => selectedPackages[index]
        ? Math.min(item.quantity, selectedPackages[index].available_quantity) : 0);
    const reservation = items.flatMap((_, index) => quantities[index] > 0
        ? [{ listing: selectedPackages[index], quantity: quantities[index], partial }] : []);
    const duplicate = new Set(reservation.map(item => item.listing.id)).size !== reservation.length;
    const needsPackage = !partial && selectedPackages.some(listing => !listing);

    return <article className="prescription-pharmacy">
        {!compact && <header>
            <PharmacyAvatar name={name} photo={photo} deferPhoto fallback={<CustomerIcon name="pharmacy" />} />
            <div>
                <h3><bdi>{name}</bdi></h3>
                <p>{[pharmacy.city, pharmacy.address].filter(Boolean).join(' · ')}</p>
            </div>
        </header>}
        <span className="prescription-selection" aria-live="polite">
            {arabic ? `تم اختيار ${reservation.length} من ${items.length}` : `${reservation.length} of ${items.length} selected`}
        </span>
        <div className="prescription-package-options">
            {items.map((item, index) => {
                const quantity = quantities[index];
                const selected = selectedPackages[index];
                const medicine = [item.name, item.strength].filter(Boolean).join(' · ');
                const strengthWarning = item.strength_mismatch && <p role="status">{arabic
                    ? 'لا يوجد تطابق مع التركيز المدخل. تحقّق من الوصفة قبل اختيار عبوة بتركيز مختلف.'
                    : 'No package matches the entered strength. Check the prescription before choosing a different strength.'}</p>;
                if (item.packages.length === 0) {
                    return <div className="prescription-unavailable" key={index}>
                        <bdi>{medicine}</bdi>
                        <strong>{arabic ? 'غير متوفر هنا' : 'Out of stock here'}</strong>
                        {strengthWarning}
                    </div>;
                }

                const placeholder = partial
                    ? (arabic ? 'تخطّي هذا الدواء' : 'Skip this medicine')
                    : (arabic ? 'اختر عبوة' : 'Choose a package');
                return <div className="prescription-stock-option" key={index}>
                    {item.suggested_name && <p role="status">{arabic ? 'هل تقصد' : 'Did you mean'} <bdi>{item.suggested_name}</bdi>?</p>}
                    {strengthWarning}
                    <Field label={<><bdi>{medicine}</bdi> <small>{arabic ? `المطلوب ${item.quantity}` : `${item.quantity} requested`}</small></>}>
                        <span className="prescription-package-picker">
                            {selected && <PublicImage src={selected.medicine.photo_url || laravelSettings.packageImage}
                                alt="" maxWidth={96} loading="lazy" width="42" height="42" />}
                            <bdi aria-hidden="true">{selected ? packageLabel(selected, arabic) : placeholder}</bdi>
                            <CustomerIcon name="chevron" />
                            <select value={selectedIds[index] ?? ''} disabled={busy} onChange={event => {
                                const nextId = event.target.value ? Number(event.target.value) : null;
                                setSelectedIds(current => current.map((id, line) => line === index ? nextId : id));
                            }}>
                                {(partial || !item.strength || item.strength_mismatch || item.suggested_name) && <option value="">{placeholder}</option>}
                                {item.packages.map(option => <option key={option.id} value={option.id}>
                                    {packageLabel(option, arabic)}
                                    {partial && ' · ' + Math.min(item.quantity, option.available_quantity) + (arabic ? ' متاح لهذا الطلب' : ' available for this order')}
                                </option>)}
                            </select>
                        </span>
                    </Field>
                    {partial && <p>{quantity > 0
                        ? (arabic ? `سيُحجز ${quantity} من ${item.quantity}` : `${quantity} of ${item.quantity} packages will be reserved`)
                        : (arabic ? 'سيتم تخطّي هذا الدواء' : 'This medicine will be skipped')}</p>}
                </div>;
            })}
        </div>
        {duplicate && <p role="status">{arabic ? 'اختر عبوة مختلفة لكل دواء.' : 'Choose a different package for each medicine line.'}</p>}
        <button type="button" className="button primary" disabled={busy || duplicate || needsPackage || reservation.length === 0}
            onClick={() => onChoose(reservation, items.flatMap((item, index) => {
                const quantity = item.quantity - quantities[index];
                return quantity > 0 ? [{ name: item.name, strength: item.strength, quantity }] : [];
            }))}>
            {partial ? (arabic ? 'أضف الأدوية المتاحة للحجز' : 'Add available medicines to reservation')
                : (arabic ? 'أضف الكل للحجز' : 'Add all to reservation')}
        </button>
    </article>;
}

export default function PrescriptionPharmacyResults({ matches, page, busy, onPage, onChoose }) {
    const partial = page.match_type === 'partial';
    const arabic = laravelSettings.language === 'ar';
    const t = (ar, en) => arabic ? ar : en;
    const results = useRef(null);
    function goToPage(number) {
        onPage(number);
        results.current.scrollIntoView({ block: 'start' });
    }
    const empty = page.match_type === 'none';
    return <section ref={results} className="prescription-results" aria-busy={busy} aria-labelledby="prescription-results-title">
        <h2 id="prescription-results-title">{partial ? t('صيدليات توفر جزءًا من الطلب', 'Pharmacies with partial stock')
            : empty ? t('لا يوجد مخزون مطابق', 'No matching stock')
                : t('صيدليات توفر كل الأدوية', 'Pharmacies with every medicine in stock')}</h2>
        {partial && <p>{t('لا تتوفر كل الكميات المطلوبة في صيدلية واحدة. راجع الأدوية والكميات المتاحة قبل الحجز.',
            'No pharmacy can fill the full order. Review the available medicines and quantities before reserving.')}</p>}
        {empty && <p>{t('لم نجد صيدلية توفر الأدوية المختارة.', 'No pharmacy has stock matching the selected medicines.')}</p>}
        {!empty && <div className="prescription-result-tools">
            <span aria-live="polite">{t('عدد الصيدليات', 'Pharmacies')} · {page.total ?? matches.length}</span>
            <label>{t('الترتيب', 'Sort by')}
                <select disabled={busy} value={page.sort ?? 'availability'}
                    onChange={event => onPage(1, { sort: event.target.value })}>
                    <option value="availability">{t('الأكثر توفّرًا', 'Most matches')}</option>
                    <option value="name_asc">{t('الاسم تصاعديًا', 'Name A–Z')}</option>
                    <option value="name_desc">{t('الاسم تنازليًا', 'Name Z–A')}</option>
                </select>
            </label>
            <label>{t('النتائج في الصفحة', 'Results per page')}
                <select disabled={busy} value={page.per_page ?? 9}
                    onChange={event => onPage(1, { perPage: Number(event.target.value) })}>
                    {[3, 6, 9, 12, 18, 24].map(size => <option key={size} value={size}>{size}</option>)}
                </select>
            </label>
        </div>}
        <div className="prescription-results-grid">
            {matches.map(match => <PharmacyMatch key={match.pharmacy.id} match={match} arabic={arabic}
                partial={partial} busy={busy} onChoose={onChoose} />)}
        </div>
        {page.last_page > 1 && <nav className="customer-list-pagination" aria-label={t('صفحات الصيدليات', 'Matching pharmacy pages')}>
            <button type="button" className="button secondary" disabled={busy || page.current_page <= 1}
                onClick={() => goToPage(page.current_page - 1)}>{t('السابق', 'Previous')}</button>
            <span>{t('صفحة', 'Page')} {page.current_page} {t('من', 'of')} {page.last_page}</span>
            <button type="button" className="button secondary" disabled={busy || page.current_page >= page.last_page}
                onClick={() => goToPage(page.current_page + 1)}>{t('التالي', 'Next')}</button>
        </nav>}
    </section>;
}
