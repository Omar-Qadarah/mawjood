import { laravelSettings } from '../services/laravel.js';
import { useEffect, useState } from 'react';
import { Icon } from '../admin/ui';
import { addToReservationDraft, readReservationDrafts, reviewDraftUrl } from './reservationDraft';

const language = laravelSettings.language === 'ar' ? 'ar' : 'en';
const words = language === 'ar' ? {
    added: 'تمت إضافة الدواء إلى المسودة.',
    quantity: count => `الكمية في المسودة: ${count}`,
    limit: 'وصلت الكمية في المسودة إلى الحد المتوفر.',
    error: 'تعذّر حفظ المسودة في هذا المتصفح.',
    review: 'راجع المسودة', close: 'إغلاق الإشعار',
} : {
    added: 'Medicine added to your draft.',
    quantity: count => `Quantity in draft: ${count}`,
    limit: 'Your draft already has the available quantity.',
    error: 'This browser could not save the draft.',
    review: 'Review draft', close: 'Dismiss notification',
};

export function useReservationDraft() {
    const [drafts, setDrafts] = useState(readReservationDrafts);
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

    function add(pharmacy, name, listing, medicine, available) {
        try {
            const result = addToReservationDraft(pharmacy, name, listing, medicine, available);
            setDrafts(result.drafts);
            setFeedback({ message: words.added, quantity: result.quantity, reviewUrl: reviewDraftUrl(pharmacy, result.drafts[pharmacy], language) });
        } catch (exception) {
            setFeedback({ message: exception.message === 'stock-limit' ? words.limit : words.error, error: true });
        }
    }

    function quantityFor(pharmacy, listing) {
        return drafts[pharmacy]?.items.find(item => String(item.id) === String(listing))?.quantity ?? 0;
    }

    return { add, quantityFor, feedback, dismiss: () => setFeedback(null) };
}

export default function ReservationDraftFeedback({ feedback, onDismiss }) {
    return <div className="reservation-draft-notifications" aria-live="polite" aria-atomic="true">
        {feedback && <div className={'reservation-draft-notice' + (feedback.error ? ' is-error' : '')}>
            <Icon name={feedback.error ? 'expiry' : 'check'} />
            <div>
                <p>{feedback.message}</p>
                {feedback.quantity > 1 && <p>{words.quantity(feedback.quantity)}</p>}
                {feedback.reviewUrl && <a href={feedback.reviewUrl}>{words.review}</a>}
            </div>
            <button className="medicine-icon" type="button" aria-label={words.close} onClick={onDismiss}>
                <Icon name="close" />
            </button>
        </div>}
    </div>;
}
