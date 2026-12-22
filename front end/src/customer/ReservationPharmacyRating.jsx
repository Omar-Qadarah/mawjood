import Toast from '../components/Toast.jsx';
import { useId, useState } from 'react';
import { arabic } from './reservationLocale';
import { rateReservationPharmacy } from '../services/reservations';
import './reservationPharmacyRating.css';

const scores = [1, 2, 3, 4, 5];
const format = new Intl.NumberFormat(arabic ? 'ar-JO' : 'en');
const t = (ar, en) => arabic ? ar : en;

export default function ReservationPharmacyRating({ reservation }) {
    const visibilityHint = useId();
    const [saved, setSaved] = useState({
        score: reservation.pharmacy_score,
        comment: reservation.pharmacy_review_comment,
    });
    const [score, setScore] = useState(null);
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (saved.score) return <div className="reservation-pharmacy-rating" role="status">
        <p>{t('تقييمك للصيدلية', 'Your pharmacy rating')}{' '}
            <strong dir="ltr">{format.format(saved.score)} / {format.format(5)}</strong>
        </p>
        {saved.comment && <p className="reservation-pharmacy-saved-comment" dir="auto">{saved.comment}</p>}
    </div>;

    async function submit(event) {
        event.preventDefault();
        if (!score || busy) return;
        setBusy(true);
        setError('');
        try {
            const { data } = await rateReservationPharmacy(reservation.id, score, comment);
            setSaved({ score: data.pharmacy_score, comment: data.pharmacy_review_comment });
        } catch {
            setError(t('تعذّر حفظ التقييم. حاول مجددًا.', 'Could not save your rating. Try again.'));
        } finally {
            setBusy(false);
        }
    }

    return <form className="reservation-pharmacy-rating" onSubmit={submit}>
        <fieldset disabled={busy}>
            <legend>{t('قيّم الصيدلية', 'Rate the pharmacy')}</legend>
            <div className="reservation-pharmacy-score-options">
                {scores.map(value => <label key={value}>
                    <input type="radio" name="pharmacy_score" value={value} checked={score === value}
                        onChange={() => setScore(value)} />
                    <span>{format.format(value)}<span className="sr-only">{t(' من ٥', ' out of 5')}</span></span>
                </label>)}
            </div>
            <label className="reservation-pharmacy-comment">
                {t('تعليق (اختياري)', 'Comment (optional)')}
                <textarea dir="auto" name="comment" rows={3} maxLength={500} value={comment} aria-describedby={visibilityHint}
                    onChange={event => setComment(event.target.value)} />
            </label>
            <small className="reservation-pharmacy-comment-hint" id={visibilityHint}>{t('سيظهر تعليقك في قسم التقييمات على صفحة الصيدلية.', 'Your comment will appear in the reviews on the pharmacy page.')}</small>
        </fieldset>
        <button type="submit" className="button primary" aria-busy={busy} disabled={busy || !score}>{t('حفظ التقييم', 'Save rating')}</button>
        {error && <Toast error>{error}</Toast>}
    </form>;
}
