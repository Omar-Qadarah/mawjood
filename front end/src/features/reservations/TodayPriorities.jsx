import { DeadlineNotice } from '../../components/PortalNotices.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useId, useState } from 'react';
import { ammanDate } from '../../api/ownerApi.js';
import './todayPriorities.css';

const initialCount = 3;

function deadline(item, live) {
    if (live) return Date.parse(item.state === 'pending' ? item.responseDeadline : item.pickupDeadline);
    return item.state === 'pending' ? item.minutes : item.pickupMinutes;
}

export default function TodayPriorities({ items, language, live, scope, pharmacyName, loading, unavailable, priorityList, onOpen }) {
    const titleId = useId();
    const listId = useId();
    const [expanded, setExpanded] = useState(false);
    const showAll = priorityList ? priorityList.page > 0 : expanded;
    const toggle = () => priorityList ? priorityList.change(showAll ? 0 : 1) : setExpanded(!expanded);
    const t = (ar, en) => language === 'ar' ? ar : en;
    const time = new Intl.DateTimeFormat(t('ar-JO', 'en-JO'), { timeStyle: 'short', timeZone: 'Asia/Amman' });
    const digits = new Intl.NumberFormat(t('ar-JO', 'en'));
    const now = Date.now();
    const today = ammanDate(now);
    const rows = items.filter(item => item.state === 'pending'
        || (item.state === 'confirmed' && (!live || item.pickupDate === today)))
        .map(item => ({ item, due: deadline(item, live) }))
        .sort((a, b) => (Number.isFinite(a.due) ? a.due : Infinity) - (Number.isFinite(b.due) ? b.due : Infinity) || a.item.id - b.item.id);

    function followUp(item) {
        const requested = item.medicines.reduce((sum, medicine) => sum + medicine.wanted, 0);
        const stockShort = item.stockBlocked || (item.heldQuantity != null
            ? item.heldQuantity < requested : item.medicines.some(medicine => medicine.held < medicine.wanted));
        const docs = item.priorityDocuments ?? item.documents;
        const missing = [];
        if (docs?.prescription === false || docs?.prescription === 'missing') missing.push(t('الوصفة غير مرفوعة', 'Prescription missing'));
        if (docs?.identity === false || docs?.identity === 'missing') missing.push(t('هوية المستلم غير مرفوعة', 'Pickup ID missing'));
        if (stockShort) missing.push(t('الكمية المحجوزة غير كافية', 'Insufficient held stock'));

        if (missing.length) return { text: missing.join(t('، ', ', ')), blocked: true };
        if (docs && item.state === 'pending' && (docs.prescription !== 'reviewed' || docs.identity !== 'reviewed')) {
            return { text: t('الوصفة والهوية بانتظار المراجعة', 'Prescription and ID awaiting review') };
        }
        return { text: item.state === 'pending'
            ? t('لا توجد نواقص مسجّلة. راجع الحجز للرد.', 'No missing items recorded. Review the reservation to respond.')
            : t('تحقّق من رمز الاستلام عند وصول العميل.', 'Verify the pickup code when the customer arrives.') };
    }

    return <section className="owner-today-priorities" aria-labelledby={titleId}>
        <header>
            <h2 id={titleId}>{t('إشعارات المتابعة', 'Follow-up alerts')}</h2>
            <span>{scope}{!unavailable && !loading && ' · ' + digits.format(priorityList?.total ?? rows.length)}</span>
        </header>
        {unavailable ? <p role="status">{t('جرّب إعادة تحميل الحجوزات لعرض الأولويات.', 'Retry loading reservations to see priorities.')}</p>
            : loading ? <Skeleton variant="notification" count={2} label={t('جارٍ تحميل الأولويات…', 'Loading priorities…')} />
                : !rows.length ? <p role="status">{t('لا توجد حجوزات تحتاج إلى رد أو استلامات مجدولة اليوم.', 'No reservations need a response and no pickups are scheduled today.')}</p>
                    : <>
                        {showAll && priorityList?.pages > 1 && <nav className="agenda-pages" aria-label={t('صفحات التنبيهات', 'Alert pages')}>
                            <button type="button" disabled={priorityList.page <= 1} onClick={() => priorityList.change(priorityList.page - 1)}>{t('السابق', 'Previous')}</button>
                            <bdi>{digits.format(priorityList.page)} / {digits.format(priorityList.pages)}</bdi>
                            <button type="button" disabled={priorityList.page >= priorityList.pages} onClick={() => priorityList.change(priorityList.page + 1)}>{t('التالي', 'Next')}</button>
                        </nav>}
                        <ol id={listId}>
                            {(showAll ? rows : rows.slice(0, initialCount)).map(({ item, due }) => {
                                const { text, blocked } = followUp(item);
                                const code = item.code || '#' + item.id;
                                const pharmacy = pharmacyName?.(item.pharmacyId);
                                const expired = live && Number.isFinite(due) && due <= now;
                                return <li key={item.id}>
                                    <div>
                                        <p><strong><bdi>{code}</bdi></strong>{pharmacy && <span> · {pharmacy}</span>}</p>
                                        <p className="owner-priority-deadline" data-overdue={expired || undefined}>
                                            {item.state === 'pending' ? t('مهلة الرد', 'Response deadline') : t('مهلة الاستلام', 'Pickup deadline')}
                                            {' · '}{!Number.isFinite(due) ? t('غير محدّدة', 'Not available') : live
                                                ? <time dateTime={new Date(due).toISOString()}>{ammanDate(due) === today ? time.format(due)
                                                    : new Intl.DateTimeFormat(t('ar-JO', 'en-JO'), { timeZone: 'Asia/Amman', dateStyle: 'short', timeStyle: 'short' }).format(due)}</time>
                                                : item.state === 'pending' ? t(digits.format(due) + ' دقيقة', digits.format(due) + ' min') : item.pickup?.[language]}
                                            {expired && t(' · انتهت المهلة', ' · Overdue')}
                                        </p>
                                        {live && !expired && <DeadlineNotice deadline={item.state === 'pending' ? item.responseDeadline : item.pickupDeadline} language={language} />}
                                        {!expired && <p className="owner-priority-follow-up" data-blocked={blocked || undefined}>{text}</p>}
                                    </div>
                                    <button type="button" className="today-outline"
                                        aria-label={t('فتح تفاصيل الحجز', 'Open reservation details') + ' ' + code}
                                        onClick={() => onOpen(item)}>{t('عرض التفاصيل', 'View details')}</button>
                                </li>;
                            })}
                        </ol>
                        {(showAll || (priorityList?.total ?? rows.length) > initialCount) && <button type="button" className="today-outline" aria-expanded={showAll}
                            aria-controls={listId} onClick={toggle}>
                            {showAll ? t('عرض الأقرب فقط', 'Show nearest only') : t('عرض كل الإشعارات', 'Show all alerts')}
                        </button>}
                    </>}
    </section>;
}
