import { draftOrigin, flyToDraft } from './draftMotion';
import Toast from '../components/Toast.jsx';
import { laravelSettings } from '../services/laravel.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { addToReservationDraft, readReservationDrafts, reviewDraftUrl } from './reservationDraft';

const language = laravelSettings.language === 'ar' ? 'ar' : 'en';
const words = language === 'ar' ? {
    added: 'تمت الإضافة للمسودة',
    quantity: count => `الكمية في المسودة: ${count}`,
    limit: 'وصلت الكمية في المسودة إلى الحد المتوفر.',
    error: 'تعذّر حفظ المسودة في هذا المتصفح.',
    review: 'راجع المسودة',
} : {
    added: 'Added to draft',
    quantity: count => `Quantity in draft: ${count}`,
    limit: 'Your draft already has the available quantity.',
    error: 'This browser could not save the draft.',
    review: 'Review draft',
};

export function useReservationDraft() {
    const [drafts, setDrafts] = useState(readReservationDrafts);
    const sequence = useRef(0);
    const [feedback, setFeedback] = useState(null);

    useEffect(() => {
        function refreshDrafts(event) {
            if (event.persisted) {
                setDrafts(readReservationDrafts());
                setFeedback(null);
            }
        }
        window.addEventListener('pageshow', refreshDrafts);
        return () => window.removeEventListener('pageshow', refreshDrafts);
    }, []);

    function add(pharmacy, name, listing, medicine, available, button) {
        try {
            const result = addToReservationDraft(pharmacy, name, listing, medicine, available);
            setDrafts(result.drafts);
            setFeedback({ sequence: ++sequence.current, origin: draftOrigin(button), medicine, message: words.added, quantity: result.quantity, reviewUrl: reviewDraftUrl(pharmacy, result.drafts[pharmacy], language) });
        } catch (exception) {
            setFeedback({ sequence: ++sequence.current, message: exception.message === 'stock-limit' ? words.limit : words.error, error: true });
        }
    }

    function quantityFor(pharmacy, listing) {
        return drafts[pharmacy]?.items.find(item => String(item.id) === String(listing))?.quantity ?? 0;
    }

    const dismiss = useCallback(() => setFeedback(null), []);
    const reviewUrlFor = pharmacy => drafts[pharmacy]?.items.length
        ? reviewDraftUrl(pharmacy, drafts[pharmacy], language) : null;

    return { add, quantityFor, feedback, dismiss, reviewUrlFor };
}

export default function ReservationDraftFeedback({ feedback, onDismiss }) {
    const animate = useCallback(label => flyToDraft(feedback?.origin, label), [feedback]);
    if (!feedback) return null;
    const { sequence, error, message, medicine, quantity, reviewUrl } = feedback;
    return <Toast key={sequence} error={error} onDismiss={onDismiss}
        detail={medicine && <>
            <bdi ref={animate} title={medicine}>{medicine}</bdi>
            <span dir="ltr" aria-label={words.quantity(quantity)}>× {quantity}</span>
        </>}
        action={reviewUrl && <a className="mw-toast-review" href={reviewUrl}>{words.review}</a>}>
        {message}
    </Toast>;
}
