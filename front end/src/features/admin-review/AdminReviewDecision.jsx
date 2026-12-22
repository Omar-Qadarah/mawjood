import Toast from '../../components/Toast.jsx';
import { useId, useLayoutEffect, useRef, useState } from 'react';

export default function AdminReviewDecision({ review, busy, error, labels, date, onDecide, canReject = true, confirmation }) {
    const [modalAction, setModalAction] = useState(null);
    const [reason, setReason] = useState('');
    const [invalid, setInvalid] = useState(false);
    const dialog = useRef(null);
    const opener = useRef(null);
    const rejectField = useRef(null);
    const cancelButton = useRef(null);
    const id = useId();

    useLayoutEffect(() => {
        if (!modalAction || !dialog.current || dialog.current.open) return;
        dialog.current.showModal();
        (modalAction === 'reject' ? rejectField : cancelButton).current?.focus({ preventScroll: true });
    }, [modalAction]);

    function reject(event) {
        event.preventDefault();
        if (!reason.trim()) {
            setInvalid(true);
            rejectField.current?.focus();
            return;
        }
        onDecide('reject', reason.trim());
    }

    function start(event, action) {
        opener.current = event.currentTarget;
        setReason('');
        setInvalid(false);
        setModalAction(action);
    }

    const reasonField = <label>{labels.requiredReason}
        <textarea ref={rejectField} value={reason} rows={3} maxLength={1000} required disabled={busy}
            aria-invalid={invalid} onChange={event => { setReason(event.target.value); setInvalid(false); }} />
    </label>;

    if (review.status !== 'pending') return <div className="admin-review-actions">
        <p role="status" data-feedback={review.status === 'rejected' ? 'danger' : undefined}>
            <strong>{labels.decision}</strong> · {labels[review.status]}{review.decided_at && <> · <time aria-label={labels.decidedAt}
                dateTime={review.decided_at}>{date(review.decided_at)}</time></>}
        </p>
        {review.rejection_reason && <p dir="auto" data-feedback="danger">{review.rejection_reason}</p>}
        {error && <Toast error>{error}</Toast>}
    </div>;

    const rejectingInModal = modalAction === 'reject';
    return <>
        <div className="admin-review-actions" aria-busy={busy}>
            {error && !modalAction && <Toast error>{error}</Toast>}
            <div className="admin-review-decision-buttons">
                <button type="button" className="admin-outline admin-primary" disabled={busy}
                    aria-haspopup="dialog" onClick={event => start(event, 'approve')}>
                    {labels.approve}
                </button>
                {canReject && <button type="button" className="admin-outline destructive-action" disabled={busy}
                    aria-haspopup="dialog" onClick={event => start(event, 'reject')}>{labels.reject}</button>}
            </div>
        </div>
        <dialog ref={dialog} className="admin-dialog admin-review-confirmation" aria-labelledby={id + '-title'}
            aria-describedby={id + '-description'} onCancel={event => { if (busy) event.preventDefault(); }}
            onClose={() => { setModalAction(null); opener.current?.focus({ preventScroll: true }); }}
            onClick={event => {
                if (busy || event.target !== event.currentTarget) return;
                const box = event.currentTarget.getBoundingClientRect();
                if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current.close();
            }}>
            {modalAction && <form noValidate aria-busy={busy} onSubmit={rejectingInModal ? reject : event => {
                event.preventDefault();
                onDecide('approve');
            }}>
                <h2 id={id + '-title'}>{rejectingInModal ? confirmation.rejectTitle : confirmation.approveTitle}</h2>
                {confirmation.subject && <p className="admin-review-confirmation-subject"><bdi>{confirmation.subject}</bdi></p>}
                <p id={id + '-description'}>{rejectingInModal ? labels.rejectDescription : confirmation.approveDescription}</p>
                {rejectingInModal && reasonField}
                {(invalid || error) && <Toast error>{invalid ? labels.reasonRequired : error}</Toast>}
                <div className="admin-dialog-actions admin-review-decision-buttons">
                    <button ref={cancelButton} type="button" className="admin-outline" disabled={busy}
                        onClick={() => dialog.current.close()}>{labels.cancel}</button>
                    <button type="submit" className={'admin-outline ' + (rejectingInModal ? 'admin-review-confirm-reject' : 'admin-primary')}
                        disabled={busy}>{busy ? labels.saving : rejectingInModal ? labels.rejectConfirm : labels.approveConfirm}</button>
                </div>
            </form>}
        </dialog>
    </>;
}
