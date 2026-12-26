import { useRef } from 'react';
import { decideReservation } from '../../api/ownerApi.js';

export default function useReservationDecisions({ live, setSelectedDocuments, setFeedback, selected, archive, setArchiveData,
    setReservations, setApiActionError, refresh, reloadSelectedDetails,
    t, language }) {
    const decisionPending = useRef(false);

    function updateReservation(changes) {
        if (live) {
            if (changes.documents) {
                setSelectedDocuments(changes.documents);
                setFeedback('reviewed');
            }
            return;
        }
        const update = previous => previous.map(item => {
            if (item.id !== selected) return item;
            const history = item.history && changes.state && item.state !== changes.state
                ? [...item.history, { state: changes.state, at: Date.now() }] : item.history;
            return { ...item, ...changes, history };
        });
        if (archive) {
            setArchiveData(update);
            setReservations(update);
        } else {
            setReservations(update);
            setArchiveData(update);
        }
    }

    async function decide(next, reason, pickupInput) {
        if (live) {
            if (decisionPending.current) return false;
            decisionPending.current = true;
            setApiActionError('');
            try {
                await decideReservation(selected, next, reason, pickupInput);
                setFeedback(next);
                refresh(value => value + 1);
                return true;
            } catch (error) {
                if (next === 'completed' && (error.message === 'The pickup code is incorrect.' || error.message === 'The pickup code attempt limit has been reached.')) {
                    reloadSelectedDetails();
                }
                if (!error.status) {
                    setApiActionError(t(
                        'تعذّر تأكيد العملية. تحقّق من اتصالك وحالة الحجز قبل المحاولة مجددًا.',
                        'Could not confirm the change. Check your connection and reservation status before retrying.',
                    ));
                    return false;
                }
                const messages = {
                    'The pickup code is incorrect.': 'رمز الاستلام غير صحيح.',
                    'The pickup code attempt limit has been reached.': 'بلغت الحد الأقصى لمحاولات إدخال رمز الاستلام.',
                    'The customer must request their pickup code first.': 'يجب أن يطلب العميل رمز الاستلام أولًا.',
                };
                const fallback = t('تعذّر تنفيذ الإجراء. تحقّق من حالة الحجز وحاول مرة أخرى.', 'Could not complete the action. Check the reservation status and try again.');
                setApiActionError(language === 'ar' ? messages[error.message] || fallback : error.message || fallback);
                return false;
            } finally {
                decisionPending.current = false;
            }
        }
        const pickup = { ar: '٢:٣٠ ظهرًا', en: '2:30 PM' };
        updateReservation(next === 'confirmed' ? { state: next, pickup, pickupMinutes: 870 } : { state: next, reason });
        setFeedback(next);
    }

    return { decide, updateReservation };
}
