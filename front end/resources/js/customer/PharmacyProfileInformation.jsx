import { formatWeeklyHours } from '../pharmacyHours';
import { cityLabel } from '../../../src/features/pharmacies/pharmacyData.js';

export default function PharmacyProfileInformation({ profile, language }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const schedule = formatWeeklyHours(profile.openingHours, ar ? {
        days: { sunday: 'الأحد', monday: 'الاثنين', tuesday: 'الثلاثاء', wednesday: 'الأربعاء',
            thursday: 'الخميس', friday: 'الجمعة', saturday: 'السبت' },
        allDay: 'على مدار الساعة', closed: 'مغلق',
    } : undefined);
    const grouped = new Map();
    for (const line of schedule?.split('\n') ?? []) {
        const [day, time] = line.split(' · ', 2);
        if (!day || !time) continue;
        grouped.set(time, [...(grouped.get(time) ?? []), day]);
    }
    const weekdays = new Intl.ListFormat(ar ? 'ar-JO' : 'en-GB', { type: 'conjunction' });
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
                {grouped.size ? <dl>{[...grouped].map(([time, days]) => <div key={time}>
                    <dt>{days.length === 7 ? t('كل أيام الأسبوع', 'Every day') : weekdays.format(days)}</dt><dd><bdi>{time}</bdi></dd>
                </div>)}</dl> : <p>{t('ساعات العمل غير متوفرة.', 'Hours are unavailable.')}</p>}
            </section>
            <section className="pharmacy-profile-insurance">
                <h3>{t('شركات التأمين', 'Insurance providers')}</h3>
                {profile.insurers.length ? <ul>{profile.insurers.map(name => <li key={name}><bdi>{name}</bdi></li>)}</ul>
                    : <p>{t('لا توجد شركات تأمين مدرجة.', 'No insurers listed.')}</p>}
            </section>
        </div>
    </section>;
}
