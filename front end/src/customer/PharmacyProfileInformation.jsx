import { useState } from 'react';
import { formatWeeklyHours, weeklyShifts } from '../pharmacyHours';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';

const arabicDays = { sunday: 'الأحد', monday: 'الاثنين', tuesday: 'الثلاثاء', wednesday: 'الأربعاء',
    thursday: 'الخميس', friday: 'الجمعة', saturday: 'السبت' };

function OpeningHours({ hours, ar }) {
    const regular = Array.isArray(hours) && hours.length && hours.every(slot => slot?.day && slot.opens_at && slot.closes_at);
    if (!regular) {
        const text = formatWeeklyHours(hours, ar ? { days: arabicDays, allDay: 'على مدار الساعة', closed: 'مغلق' } : undefined);
        return <p style={{ whiteSpace: 'pre-line' }}>{text || (ar ? 'ساعات العمل غير متوفرة.' : 'Hours are unavailable.')}</p>;
    }
    const dayNames = days => {
        if (days.length === 7) return ar ? 'كل أيام الأسبوع' : 'Every day';
        const names = days.map(({ day, label }) => ar ? arabicDays[day] : label);
        const order = Object.keys(arabicDays);
        if (days.length > 1 && days.every(({ day }, i) => order.indexOf(day) === (order.indexOf(days[0].day) + i) % 7)) {
            return names[0] + ' – ' + names.at(-1);
        }
        return new Intl.ListFormat(ar ? 'ar-JO' : 'en-GB').format(names);
    };
    const clock = value => {
        const hour = Number(value.slice(0, 2)) % 24;
        return (hour % 12 || 12) + value.slice(2) + ' ' + (ar ? (hour < 12 ? 'ص' : 'م') : (hour < 12 ? 'AM' : 'PM'));
    };
    return <dl className="profile-shifts">{weeklyShifts(hours).map(({ days, slots, continued }) =>
        <div key={days[0].day}>
            <dt>{dayNames(days)}</dt>
            <dd>{slots.length ? slots.map(({ start, end, overnight }) =>
                <span key={start}>{start === '00:00' && end === '24:00' ? (ar ? 'على مدار الساعة' : 'Open 24 hours') : <>
                    <bdi dir={ar ? 'rtl' : 'ltr'}>{clock(start)} – {clock(end)}</bdi>
                    {overnight && <small className="shift-day-note">{ar ? 'اليوم التالي' : 'Next day'}</small>}
                </>}</span>) : continued ? (ar ? 'امتداد لدوام اليوم السابق فقط' : 'Previous shift only') : (ar ? 'مغلق' : 'Closed')}</dd>
        </div>)}</dl>;
}

function InsuranceProviders({ insurers, ar }) {
    const [expanded, setExpanded] = useState(false);
    const [query, setQuery] = useState('');
    const names = [...new Set(insurers)];
    const filtered = expanded ? names.filter(name => name.toLowerCase().includes(query.trim().toLowerCase())) : names.slice(0, 3);
    const search = ar ? 'ابحث عن شركة تأمين' : 'Search providers';
    return <section className="pharmacy-profile-insurance">
        <h3>{ar ? 'شركات التأمين' : 'Insurance providers'} {names.length > 3 && <small>({names.length})</small>}</h3>
        {expanded && names.length >= 10 && <input type="search" aria-label={search} placeholder={search}
            value={query} onChange={event => setQuery(event.target.value)} />}
        {filtered.length ? <ul tabIndex={expanded ? 0 : undefined} key={query}>
            {filtered.map(name => <li key={name}><bdi>{name}</bdi></li>)}</ul>
            : <p role="status">{names.length ? (ar ? 'لا توجد نتائج' : 'No matches') : (ar ? 'لا توجد شركات تأمين مدرجة.' : 'No insurers listed.')}</p>}
        {names.length > 3 && <button type="button" aria-expanded={expanded}
            onClick={() => { setExpanded(!expanded); setQuery(''); }}>
            {expanded ? (ar ? 'عرض أقل' : 'Show less') : (ar ? 'عرض الكل' : 'Show all') + ' (+' + (names.length - 3) + ')'}
        </button>}
    </section>;
}

export default function PharmacyProfileInformation({ profile, language }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    return <section className="pharmacy-profile-panel pharmacy-profile-information" aria-labelledby="pharmacy-information">
        <h2 id="pharmacy-information">{t('معلومات الصيدلية', 'Pharmacy information')}</h2>
        <div className="pharmacy-profile-info-grid">
            <section>
                <h3>{t('الاتصال والعنوان', 'Contact and address')}</h3>
                <dl>
                    <div><dt>{t('العنوان', 'Address')}</dt><dd><bdi>{profile.address || cityLabel(profile.city, language)}</bdi></dd></div>
                    <div><dt>{t('الهاتف', 'Phone')}</dt><dd>{profile.phone
                        ? <a className="pharmacy-profile-phone" href={'tel:' + profile.phone.replace(/[^+\d]/g, '')}><bdi>{profile.phone}</bdi></a>
                        : t('غير متوفر', 'Unavailable')}</dd></div>
                    {profile.jfdaNumber && <div><dt>{t('رقم الترخيص', 'Licence number')}</dt><dd><bdi>{profile.jfdaNumber}</bdi></dd></div>}
                </dl>
            </section>
            <section>
                <h3>{t('ساعات العمل', 'Opening hours')} <small>{t('بتوقيت عمّان', 'Amman time')}</small></h3>
                {profile.sampleOpeningHours && <small>{t('ساعات عمل تقديرية', 'Estimated hours')}</small>}
                <OpeningHours hours={profile.openingHours} ar={ar} />
            </section>
            <InsuranceProviders key={profile.id} insurers={profile.insurers} ar={ar} />
        </div>
    </section>;
}
