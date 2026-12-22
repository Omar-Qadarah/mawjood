import { useState } from 'react';
import { useNavigate } from 'react-router';
import { arabic, language, medicineName, pharmacyName } from './reservationLocale';
import { readReservationDrafts, saveReservationDraft, reviewDraftUrl } from './reservationDraft';
import { isReservationId } from './reservationSelection';
import { mergeDraftItems } from './mergeDraftItems';
import Toast from '../components/Toast';
import CustomerDialog from './CustomerDialog';

export default function RepeatReservation({ reservation }) {
    const navigate = useNavigate();
    const [confirm, setConfirm] = useState(false);
    const [error, setError] = useState(false);
    const id = reservation.pharmacy_id;
    const label = arabic ? 'إعادة الحجز' : 'Book again';
    if (!isReservationId(id) || !reservation.items?.length) return null;
    const valid = reservation.items.every(item => isReservationId(item.inventory_item_id)
        && Number.isSafeInteger(item.quantity) && item.quantity > 0);

    function repeat() {
        const previous = readReservationDrafts()[id];
        if (previous && !confirm) {
            setConfirm(true);
            return;
        }
        const lines = mergeDraftItems(previous?.items ?? [], reservation.items.map(item => ({
            id: item.inventory_item_id, name: medicineName(item), quantity: item.quantity,
        })));
        try {
            const drafts = saveReservationDraft(id, pharmacyName(reservation), lines);
            navigate(reviewDraftUrl(id, drafts[id], language));
        } catch {
            setConfirm(false);
            setError(true);
        }
    }

    return <section className="mw-repeat">
        <p>{!valid ? (arabic ? 'بعض الأصناف لم تعد مدرجة في المخزون.' : 'Some items are no longer listed.')
            : arabic ? 'راجع التوفر والأسعار الحالية قبل إرسال حجز جديد.' : 'Review current availability and prices before submitting a new reservation.'}</p>
        {valid && <button type="button" className="mw-draft-action" onClick={repeat}>{label}</button>}
        {confirm && <CustomerDialog title={label} onClose={() => setConfirm(false)}>
            <p>{arabic ? 'لديك مسودة في هذه الصيدلية. نضيف الأدوية إليها ونحتفظ بالكمية الأكبر لكل صنف مشترك. هل تريد المتابعة؟'
                : 'You have a draft at this pharmacy. Add these medicines and keep the higher quantity for each shared item?'}</p>
            <div className="reference-dialog-actions">
                <button type="button" className="button secondary" onClick={() => setConfirm(false)}>{arabic ? 'إلغاء' : 'Cancel'}</button>
                <button type="button" className="mw-draft-action" onClick={repeat}>{arabic ? 'دمج ومراجعة' : 'Merge and review'}</button>
            </div>
        </CustomerDialog>}
        {error && <Toast error onDismiss={() => setError(false)}>{arabic ? 'تعذّر حفظ المسودة.' : 'Could not save the draft.'}</Toast>}
    </section>;
}
