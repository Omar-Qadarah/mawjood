import { useEffect, useRef, useState } from 'react';
import { createReservation } from '../services/reservations';
import { arabic, reservationDetailsUrl } from './reservationLocale';
import './duplicate-reservation.css';

export default function useReservationSubmission() {
    const dialog = useRef(null);
    const pending = useRef(null);
    const [existing, setExisting] = useState(null);

    useEffect(() => () => pending.current?.(false), []);

    async function submitReservation(body) {
        let confirmed = null;
        while (dialog.current) {
            try {
                return await createReservation({ ...body, confirmed_duplicate_of: confirmed });
            } catch (error) {
                if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
                    error.code = 'reservation_connection_lost';
                    error.message = arabic ? 'انقطع الاتصال. راجع حجوزاتك أو أعد المحاولة بنفس الطلب.'
                        : 'Connection lost. Check your reservations or retry the same request.';
                }
                if (error.code === 'reservation_match_changed' && arabic) {
                    error.message = 'الحجز السابق لم يعد نشطًا. راجع طلبك قبل إرساله من جديد.';
                }
                if (error.code !== 'duplicate_reservation' || !error.reservationId || !dialog.current) throw error;
                setExisting(error.reservationId);
                dialog.current.returnValue = '';
                dialog.current.showModal();
                const proceed = await new Promise(resolve => { pending.current = resolve; });
                if (!proceed) return null;
                confirmed = error.reservationId;
            }
        }
        return null;
    }

    const duplicateDialog = <dialog className="duplicate-booking" ref={dialog} aria-labelledby="duplicate-title"
        onClose={event => {
            pending.current?.(event.currentTarget.returnValue === 'repeat');
            pending.current = null;
        }}>
        <h2 id="duplicate-title">{arabic ? 'عندك حجز نشط بنفس التفاصيل' : 'You already have a matching reservation'}</h2>
        <p>{arabic ? 'نفس الأدوية والكميات محجوزة في هذه الصيدلية. هل تريد حجز كمية إضافية؟'
            : 'You already reserved these medicines in the same quantities at this pharmacy. Reserve them again?'}</p>
        <form method="dialog">
            <button value="cancel">{arabic ? 'رجوع' : 'Go back'}</button>
            {existing && <a href={reservationDetailsUrl(existing)}>{arabic ? 'عرض الحجز الحالي' : 'View existing reservation'}</a>}
            <button value="repeat">{arabic ? 'تأكيد حجز إضافي' : 'Confirm additional reservation'}</button>
        </form>
    </dialog>;

    return { submitReservation, duplicateDialog };
}
