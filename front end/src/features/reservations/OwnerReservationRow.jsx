import { DeadlineNotice } from '../../components/PortalNotices.jsx';
import ReservationPaymentBadge from './ReservationPaymentBadge.jsx';
import { reservationStatuses } from '../../data/ownerReservationData.js';
import { stockIssue, totalPacks } from './ownerReservationFilters.js';

function packLabel(count, language, digits) {
    if (language === 'en') return count + (count === 1 ? ' pack' : ' packs');
    if (count === 1) return 'عبوة واحدة';
    if (count === 2) return 'عبوتان';
    return digits(count) + ' عبوات';
}

function medicineLabel(medicines, language, digits) {
    if (medicines.length <= 1) {
        return medicines[0]?.name[language] || (language === 'ar' ? 'حجز' : 'Reservation');
    }
    if (language === 'en') return medicines.length + ' medicines';
    return medicines.length === 2 ? 'دواءان' : digits(medicines.length) + ' أدوية';
}

export default function OwnerReservationRow({
    item, selected, language, digits, archive, tab, regionName, code, paymentStatus, select,
}) {
    const payment = <ReservationPaymentBadge status={paymentStatus} bookingState={archive ? item.state : undefined} refund={item.refundStatus} language={language} />;
    const ar = language === 'ar';
    const { medicines, minutes, state } = item;
    const deadline = archive ? null : tab === 'pending'
        ? (ar ? digits(minutes) + ' دقيقة' : minutes + ' min')
        : item.pickup?.[language];

    return <button className="owner-today-row" type="button" data-record={item.id} data-reservation={item.id}
        aria-pressed={item.id === selected} onClick={() => select(item.id)}>
        {archive ? <>
            <strong><bdi className="portal-reservation-code">{code}</bdi></strong>
            <span className="owner-reservation-cell">
                <span className="owner-portal-badge" data-status={state}>{state === 'pending' ? (ar ? 'بانتظار رد' : 'Pending') : reservationStatuses[state][language]}</span>
            </span>
            <span className="owner-reservation-cell">{payment}</span>
            <span className="owner-reservation-cell">{regionName(item.region)}</span>
            <span className="owner-reservation-cell"><bdi>{item.total}</bdi></span>
        </> : <>
            <span>
                <span className="owner-today-row-name">
                    <bdi>{code}</bdi>
                    <strong>{medicineLabel(medicines, language, digits)}</strong>
                </span>
                {medicines.length === 1 && <small>{medicines[0].pack[language]}</small>}
            </span>
            <span className="owner-today-quantity">{packLabel(totalPacks(item), language, digits)}</span>
            <span className="owner-today-time">
                {tab === 'pending' && item.responseDeadline
                    ? <DeadlineNotice deadline={item.responseDeadline} language={language} showMinutes />
                    : deadline}
                {stockIssue(item) && <small className="portal-notice" data-tone="danger">{ar ? 'مشكلة بالمخزون' : 'Stock issue'}</small>}
                {payment}
            </span>
        </>}
    </button>;
}

