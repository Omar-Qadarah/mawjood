import ContactPharmacyLink from './ContactPharmacyLink';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useEffect, useState } from 'react';
import { getPickupCode } from '../services/reservations';
import { arabic, reservationDateTime } from './reservationLocale';

const t = (ar, en) => arabic ? ar : en;

export default function CustomerReservationPickup({ reservation, expired }) {
    const [code, setCode] = useState(null);
    const [error, setError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const { id, status, pickup_deadline: pickupDeadline, response_deadline: responseDeadline } = reservation;
    const active = status === 'confirmed' && Boolean(pickupDeadline) && !expired;
    const chooseCash = active && reservation.pickup_code_state === 'choose';
    const waiting = active && reservation.pickup_code_state === 'awaiting_payment';
    const refundBlocked = active && reservation.pickup_code_state === 'refund_blocked';
    const locked = active && reservation.pickup_code_state === 'locked';
    const showCode = active && !locked && !chooseCash && !waiting && !refundBlocked;

    useEffect(() => {
        if (!showCode) return;
        const controller = new AbortController();
        setError(false);
        getPickupCode(id, controller.signal).then(({ data }) => {
            if (!controller.signal.aborted) setCode(data.pickup_code);
        }).catch(() => {
            if (!controller.signal.aborted) { setCode(null); setError(true); }
        });
        return () => controller.abort();
    }, [id, showCode, attempt]);

    const completed = status === 'completed' && (reservation.receipt?.picked_up_at || reservation.status_changed_at);
    const deadline = completed || (status === 'pending' ? responseDeadline : pickupDeadline || responseDeadline);
    const contact = reservation.pharmacy_contact_url && <ContactPharmacyLink reservation={reservation} />;
    if (!deadline || ['rejected', 'cancelled'].includes(status)) {
        return contact ? <div className="customer-booking-actions">{contact}</div> : null;
    }

    const deadlineLabel = completed ? t('تم الاستلام في', 'Picked up at')
        : status === 'pending' || !pickupDeadline ? t('مهلة رد الصيدلية', 'Pharmacy response deadline') : t('مهلة الاستلام', 'Pickup deadline');

    return <section className="customer-booking-pickup" data-columns={active && !chooseCash ? 'two' : undefined}>
        {locked && <p role="status">{t('تم قفل رمز الاستلام بعد خمس محاولات غير صحيحة. تواصل مع الصيدلية.', 'Pickup code locked after five incorrect attempts. Contact the pharmacy.')}</p>}
        {refundBlocked && <p>{t('الاستلام متوقف بسبب استرداد دفعة البطاقة.', 'Pickup is blocked because of a card refund.')}</p>}
        {waiting && <div><h2>{t('رمز الاستلام', 'Pickup code')}</h2>
            <p>{t('يظهر الرمز بعد تأكيد الدفع بالبطاقة.', 'The code appears after card payment is confirmed.')}</p>
        </div>}
        {showCode && <div>
            <h2>{t('رمز الاستلام', 'Pickup code')}</h2>
            {code ? <>
                <bdi className="customer-pickup-code" dir="ltr">{code}</bdi>
                <p>{t('أرِ الرمز للصيدلي عند الاستلام.', 'Show this code to the pharmacist at pickup.')}</p>
            </> : error ? <div>
                <Toast error>{t('تعذّر تحميل رمز الاستلام.', 'Could not load the pickup code.')}</Toast>
                <button type="button" className="customer-booking-button" onClick={() => setAttempt(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
            </div> : <Skeleton variant="compact" label={t('جارٍ تحميل رمز الاستلام…', 'Loading pickup code…')} />}
        </div>}
        <div className="customer-booking-deadline">
            <div>
                <h2>{deadlineLabel}</h2>
                <time dateTime={deadline}>{reservationDateTime.format(new Date(deadline))}</time>
                <p>{t('بتوقيت عمّان', 'Amman time')}</p>
            </div>
            {contact}
        </div>
    </section>;
}
