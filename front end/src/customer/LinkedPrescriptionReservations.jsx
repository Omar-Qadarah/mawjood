import { useState } from 'react';
import { Notice } from '../admin/ui';
import { getPickupCode } from '../services/reservations';
import CancelPickup from './CancelPickup';
import ContactPharmacyLink from './ContactPharmacyLink';
import ReceiptLinks from './ReceiptLinks';
import PickupPayment from './PickupPayment';
import PickupCheckout from './PickupCheckout';
import { arabic, declineMessage, language, medicineName, pharmacyName, reservationDetailsUrl, reservationStatuses } from './reservationLocale';

function PharmacyPickupCode({ reservation }) {
    const [code, setCode] = useState(null);
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const chooseCash = reservation.pickup_code_state === 'choose';

    if (reservation.pickup_code_state === 'locked') {
        return <p role="status">{arabic ? 'تم قفل رمز الاستلام بعد خمس محاولات غير صحيحة. تواصل مع الصيدلية.' : 'Pickup code locked after five incorrect attempts. Contact the pharmacy.'}</p>;
    }
    if (reservation.pickup_code_state === 'refund_blocked') {
        return <p>{arabic ? 'الاستلام متوقف بسبب استرداد دفعة البطاقة.' : 'Pickup is blocked because of a card refund.'}</p>;
    }
    if (reservation.pickup_code_state === 'awaiting_payment') {
        return <p>{arabic ? 'يظهر رمز الاستلام بعد تأكيد الدفع بالبطاقة.' : 'The pickup code appears after card payment is confirmed.'}</p>;
    }

    async function togglePickupCode() {
        if (visible) {
            setVisible(false);
            return;
        }
        setBusy(true);
        setError('');
        try {
            const { data } = await getPickupCode(reservation.id, undefined, chooseCash);
            setCode(data.pickup_code);
            setVisible(true);
        } catch (exception) {
            setError(arabic ? 'تعذّر تحميل رمز الاستلام. حاول مجددًا.' : exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <div className="linked-pickup-code">
        <button className="button primary" type="button" disabled={busy} onClick={togglePickupCode}>
            {busy ? (arabic ? 'جارٍ تحميل رمز الاستلام…' : 'Loading pickup code…')
                : visible ? (arabic ? 'إخفاء رمز الاستلام' : 'Hide pickup code')
                : chooseCash && !code ? (arabic ? 'اختيار الدفع نقدًا' : 'Choose cash at pickup')
                : (arabic ? 'عرض رمز الاستلام' : 'Show pickup code')}
        </button>
        {visible && <p role="status">{arabic ? 'رمز الاستلام' : 'Pickup code'} <strong dir="ltr">{code}</strong></p>}
        <Notice error>{error}</Notice>
    </div>;
}

export default function LinkedPrescriptionReservations({ reservations, remaining, reasons, onCancelled, checkoutProps }) {
    return <article className="linked-prescription">
        <h2>{arabic ? 'الحجوزات المرتبطة' : 'Linked reservations'}</h2>
        <div className="linked-prescription-pharmacies">
            {reservations.map(reservation => <section className="linked-prescription-pharmacy" key={reservation.id} id={'pickup-' + reservation.id}>
                <header>
                    <h3><bdi>{pharmacyName(reservation)}</bdi></h3>
                    <span className={'status status-' + reservation.status}>{reservationStatuses[reservation.status] ?? reservation.status}</span>
                </header>
                <PickupPayment payment={reservation.payment} paymentStatus={reservation.payment_status} />
                <PickupCheckout reservation={reservation} {...checkoutProps} />
                {reservation.decline_message && <small className="table-secondary">{declineMessage(reservation)}</small>}
                <ul className="reservation-lines">
                    {reservation.items.map((item, index) => <li key={index}>
                        <bdi>{medicineName(item)}</bdi>
                        <strong>{item.quantity} {item.quantity === 1 ? 'package' : 'packages'}</strong>
                    {remaining.resumeFromId && <a className="button primary"
                        href={'/search?continue_from=' + remaining.resumeFromId + '&lang=' + language + '&line=' + index}>
                        {arabic ? 'ابحث عن' : 'Search for'} <bdi>{item.name}</bdi>
                    </a>}
                    </li>)}
                </ul>
                {reservation.status === 'confirmed' && <PharmacyPickupCode reservation={reservation} />}
                <div className="customer-reservation-links">
                    <a className="button secondary" href={reservationDetailsUrl(reservation.id)}>
                        {arabic ? 'عرض الحجز' : 'View reservation'} {reservation.code}
                    </a>
                    <ContactPharmacyLink reservation={reservation} />
                    <ReceiptLinks reservation={reservation} />
                    <CancelPickup reservation={reservation} reasons={reasons} onCancelled={onCancelled} />
                </div>
            </section>)}
        </div>
        <section className="reservation-remaining">
            <h3>{arabic ? 'الأدوية المتبقية' : 'Medicines still needed'}</h3>
            {remaining.items.length === 0 ? <p>{arabic ? 'لا توجد أدوية متبقية في هذا البحث.' : 'No remaining medicines in this search.'}</p>
                : <ul className="reservation-lines">{remaining.items.map((item, index) => <li key={index}>
                    <span>{[item.name, item.strength].filter(Boolean).join(' · ')}</span>
                    <strong>{item.quantity} {item.quantity === 1 ? 'package' : 'packages'}</strong>
                    {remaining.resumeFromId && <a className="button primary"
                        href={'/search?continue_from=' + remaining.resumeFromId + '&lang=' + language + '&line=' + index}>
                        {arabic ? 'ابحث عن' : 'Search for'} <bdi>{item.name}</bdi>
                    </a>}
                </li>)}</ul>}

        </section>
    </article>;
}
