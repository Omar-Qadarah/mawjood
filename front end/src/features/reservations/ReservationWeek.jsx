import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useId } from 'react';
import './reservationWeek.css';

const states = ['pending', 'confirmed', 'completed', 'expired'];
const total = day => states.reduce((sum, key) => sum + day[key], 0);
const atNoon = day => new Date(day + 'T12:00:00Z');

export default function ReservationWeek({ language, result, onDay, onRetry, children }) {
    const title = useId();
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    const locale = t('ar-JO', 'en-GB');
    const format = options => new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Amman', ...options });
    const short = format({ day: 'numeric', month: 'short' });
    const full = format({ weekday: 'long', day: 'numeric', month: 'long' });
    const number = new Intl.NumberFormat(locale);
    const week = result.data?.week;
    const day = week?.days.find(item => item.date === week.selected);
    const names = t(['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'],
        ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    const labels = t(['بانتظار الرد', 'للاستلام', 'تم الاستلام', 'انتهت المهلة'], ['Awaiting reply', 'To collect', 'Picked up', 'Expired']);

    return <section className="reservation-week" aria-labelledby={title}>
        <h2 className="agenda-range" id={title}>{week
            ? short.formatRange(atNoon(week.days[0].date), atNoon(week.days[6].date))
            : t('هذا الأسبوع', 'This week')}</h2>
        {result.error ? <div className="agenda-message">
            <Toast error>{t('تعذّر تحميل الأسبوع.', 'Unable to load this week.')}</Toast>
            <button type="button" onClick={onRetry}>{t('العودة لليوم وإعادة المحاولة', 'Retry from today')}</button>
        </div> : !day ? <Skeleton variant="table" label={t('جارٍ تحميل الأسبوع…', 'Loading week…')} /> : <>
            <div className="agenda-days" role="group" aria-labelledby={title}>
                {week.days.map((entry, index) => {
                    const active = entry.date === week.selected;
                    const date = atNoon(entry.date);
                    const count = number.format(total(entry));
                    return <button type="button" key={entry.date} aria-pressed={active}
                        aria-current={entry.date === week.today ? 'date' : undefined}
                        aria-label={full.format(date) + ' · ' + t('عدد الحجوزات ', 'Reservations ') + count}
                        onClick={() => { if (!active) onDay(entry.date === week.today ? '' : entry.date); }}>
                        <span>{names[index]}</span>
                        <strong>{number.format(date.getUTCDate())}</strong>
                        <small>{count}</small>
                    </button>;
                })}
            </div>
            <div className="agenda-summary" aria-live="polite">
                <div><h3>{full.format(atNoon(day.date))}</h3>
                    {day.date === week.today ? <span>{t('اليوم', 'Today')}</span>
                        : <button type="button" onClick={() => onDay('')}>{t('العودة لليوم', 'Back to today')}</button>}
                </div>
                <dl>{states.map((key, index) => <div key={key} data-state={key}>
                    <dt>{labels[index]}</dt><dd>{number.format(day[key])}</dd>
                </div>)}</dl>
            </div>
        </>}
        {children}
    </section>;
}

export function AgendaRows({ language, items, alerts, onOpen }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const time = new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { timeStyle: 'short', timeZone: 'Asia/Amman' });
    const labels = { pending: t('مهلة الرد', 'Response due'), confirmed: t('مهلة الاستلام', 'Pickup due'),
        completed: t('تم الاستلام', 'Picked up'), expired: t('انتهت المهلة', 'Expired') };
    return <section className="agenda-events">
        {!alerts && <h3>{t('حجوزات اليوم المحدّد', 'Selected day’s reservations')}</h3>}
        {!items.length && <p className="agenda-message" role="status">{alerts ? t('لا توجد مهل رد أو استلام لهذا اليوم.', 'No reply or pickup deadlines for this day.')
            : t('لا توجد حجوزات لهذا اليوم.', 'No reservations for this day.')}</p>}
        {items.map(item => {
            const pharmacy = item.pharmacy;
            const overdue = ['pending', 'confirmed'].includes(item.status) && Date.parse(item.event_time) <= Date.now();
            return <button key={item.id} type="button" onClick={() => onOpen(item.id)}>
                <span><strong><bdi>{alerts ? '#' + item.id : item.code || '#' + item.id}</bdi></strong>
                    <span>{language === 'ar' ? pharmacy?.name_ar || pharmacy?.name_en : pharmacy?.name_en || pharmacy?.name_ar}</span></span>
                <span data-overdue={overdue}><span>{labels[item.status]}{overdue && t(' · انتهت', ' · Overdue')}</span>
                    <time dateTime={item.event_time}>{time.format(new Date(item.event_time))}</time></span>
            </button>;
        })}
    </section>;
}
