import { rememberReservationFeedback } from './reservationFeedback.js';
import { useState } from 'react';
import { Field, Notice } from '../admin/ui';
import { cancelCustomerReservation } from '../services/reservations';
import { arabic, pharmacyName } from './reservationLocale';

const copy = arabic ? {
    reason: 'سبب الإلغاء', select: 'اختر سببًا', keep: 'الاحتفاظ بالحجز', cancel: 'إلغاء الحجز',
    confirm: 'تأكيد الإلغاء', busy: 'جارٍ الإلغاء…', error: 'تعذّر تأكيد الإلغاء. تحقّق من حالة الحجز قبل المحاولة مجددًا.',
    contact: 'تواصل مع الصيدلية لإلغاء الحجز بعد بدء الدفع عبر Stripe.',
    reasons: {
        no_longer_needed: 'لم أعد بحاجة إليه', found_elsewhere: 'وجدته في مكان آخر',
        ordered_by_mistake: 'حجزته بالخطأ', unable_to_pick_up: 'لا أستطيع الاستلام', other: 'سبب آخر',
    },
} : {
    reason: 'Cancellation reason', select: 'Select a reason', keep: 'Keep reservation', cancel: 'Cancel reservation',
    confirm: 'Confirm cancellation', busy: 'Cancelling…',
    error: 'Could not confirm cancellation. Check the reservation status before trying again.',
    contact: 'Contact the pharmacy to cancel after starting Stripe checkout.',
    reasons: {},
};

export default function CancelPickup({ reservation, reasons, onCancelled }) {
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (reservation.customer_cancellation_reason) {
        const code = Object.keys(reasons).find(key => reasons[key] === reservation.customer_cancellation_reason);
        return <small className="table-secondary">{copy.reason} · {copy.reasons[code] ?? reservation.customer_cancellation_reason}</small>;
    }

    if (reservation.customer_cancellation === 'contact_pharmacy') {
        return <small className="table-secondary">{copy.contact}</small>;
    }

    if (reservation.customer_cancellation !== 'available') return null;

    async function confirm(event) {
        event.preventDefault();
        if (busy) return;
        const reason = new FormData(event.currentTarget).get('reason');
        setBusy(true);
        setError('');
        try {
            await cancelCustomerReservation(reservation.id, reason);
            rememberReservationFeedback(reservation.id, 'cancelled');
            setConfirming(false);
            onCancelled(reservation);
        } catch (exception) {
            setError(arabic || !exception.status ? copy.error : exception.message);
        } finally {
            setBusy(false);
        }
    }

    return confirming ? <form className="customer-cancel-confirmation" onSubmit={confirm}>
        <p>{arabic ? 'هل تريد إلغاء الحجز لدى' : 'Cancel pickup at'} <bdi>{pharmacyName(reservation)}</bdi>{arabic ? '؟' : '?'}</p>
        <Field label={copy.reason}>
            <select name="reason" defaultValue="" required disabled={busy}>
                <option value="" disabled>{copy.select}</option>
                {Object.entries(reasons).map(([value, label]) => <option key={value} value={value}>{copy.reasons[value] ?? label}</option>)}
            </select>
        </Field>
        <div className="customer-reservation-links">
            <button className="button secondary" type="button" disabled={busy}
                onClick={() => { setConfirming(false); setError(''); }}>{copy.keep}</button>
            <button className="button danger" type="submit" aria-busy={busy} data-error={Boolean(error)} disabled={busy}>
                {busy ? copy.busy : copy.confirm}
            </button>
        </div>
        <Notice error>{error}</Notice>
    </form> : <button className="button secondary destructive-action" type="button"
        aria-label={copy.cancel + ' ' + reservation.code} onClick={() => setConfirming(true)}>{copy.cancel}</button>;
}
