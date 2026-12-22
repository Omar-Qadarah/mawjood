import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import { useEffect, useRef } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { reviewPharmacy } from './reviewCopy.js';
import AdminReviewDecision from './AdminReviewDecision.jsx';

function fieldValue(key, value, language) {
    if (value == null || value === '') return '—';
    if (key === 'email') return displayEmail(value);
    if (key === 'opening_hours' && Array.isArray(value)) {
        const days = language === 'ar'
            ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
            : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        return value.map(slot => (
            <div key={(slot.day ?? slot.date) + slot.opens_at}>
                {slot.date ?? days[weekdays.indexOf(slot.day)] ?? slot.day} <bdi>{slot.opens_at}–{slot.closes_at}</bdi>
            </div>
        ));
    }
    if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
    return <bdi>{String(value)}</bdi>;
}

export default function ReviewRequestDetails({ row, detail, loading, error, actionError, busy, expanded, labels, language, date, digits, onToggle, onClose, onRetry, onDecide, onSelect }) {
    const title = useRef(null);

    useEffect(() => { title.current.focus({ preventScroll: true }); }, []);

    const t = (ar, en) => language === 'ar' ? ar : en;
    const item = detail ?? row;
    const confirmation = {
        subject: detail?.type === 'insurance_company' && detail.proposed_data?.name
            ? detail.proposed_data.name : detail?.pharmacy && reviewPharmacy(detail, language),
        approveTitle: t('تأكيد قبول الطلب', 'Confirm request approval'),
        approveDescription: t('سيتم اعتماد البيانات المقترحة في هذا الطلب بعد التأكيد.', 'Confirming will apply the changes proposed in this request.'),
        rejectTitle: t('تأكيد رفض الطلب', 'Confirm request rejection'),
    };
    const resubmission = detail?.resubmission;
    const revisionChanges = Object.entries(resubmission?.changes ?? {});
    const changes = Object.entries(detail?.changed_fields ?? {});
    const photos = Object.entries(detail?.proposed_data ?? {}).filter(([key]) => key === 'profile_photo_url' || key === 'cover_photo_url');

    return (
        <aside className="admin-panel admin-review-details" aria-labelledby="admin-review-detail-title">
            <header className="admin-review-detail-heading">
                <div>
                    <h2 id="admin-review-detail-title" tabIndex={-1} ref={title}>{labels.request} <bdi>#{digits(item.id)}</bdi></h2>
                    {item.status && <span className="admin-review-badge" data-status={item.status}>{labels[item.status]}</span>}
                    {item.revision_of_id && <span className="admin-review-badge admin-review-resubmitted">{labels.resubmitted}</span>}
                    <span>{labels[item.type]}</span>
                </div>
                <div className="admin-review-detail-controls">
                    <button type="button" className="admin-outline admin-icon-button admin-review-expand" disabled={busy}
                        aria-label={expanded ? labels.restore : labels.expand} title={expanded ? labels.restore : labels.expand} onClick={onToggle}>
                        <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
                    </button>
                    <button type="button" className="admin-outline admin-icon-button" disabled={busy} aria-label={labels.close} title={labels.close} onClick={onClose}>
                        <AdminIcon name="close" />
                    </button>
                </div>
            </header>
            <div className="admin-review-detail-body" aria-busy={loading}>
                {loading && <Skeleton variant="detail" label={labels.loading} />}
                {error && <div>
                    <Toast error>{error}</Toast>
                    <button type="button" className="admin-outline" onClick={onRetry}>{labels.retry}</button>
                </div>}
                {detail && <>
                    <dl className="admin-review-context">
                        <div><dt>{labels.type}</dt><dd>{labels[detail.type]}</dd></div>
                        <div><dt>{labels.submitted}</dt><dd><time dateTime={detail.submitted_at}>{date(detail.submitted_at)}</time></dd></div>
                        <div><dt>{labels.submittedBy}</dt><dd><bdi>#{digits(detail.submitted_by)}</bdi></dd></div>
                        <div><dt>{labels.pharmacy}</dt><dd><bdi>{reviewPharmacy(detail, language)}</bdi></dd></div>
                        {detail.revision_of_id && <div><dt>{labels.revision}</dt><dd>
                            <button type="button" className="admin-review-link" disabled={busy} onClick={() => onSelect({ id: detail.revision_of_id }, true)}>
                                <bdi>#{digits(detail.revision_of_id)}</bdi>
                            </button>
                        </dd></div>}
                    </dl>
                    {resubmission && <section className="admin-review-resubmission">
                        {resubmission.previous_rejection_reason && <div className="admin-review-previous-rejection" data-feedback="danger">
                            <h3>{labels.previousRejection} <bdi>#{digits(detail.revision_of_id)}</bdi></h3>
                            <p dir="auto">{resubmission.previous_rejection_reason}</p>
                        </div>}
                        <h3>{labels.revisionChanges}</h3>
                        {revisionChanges.length ? <table className="admin-review-compare">
                            <thead><tr><th>{labels.field}</th><th>{labels.originalRequest} <bdi>#{digits(resubmission.original_id)}</bdi></th>
                                <th>{labels.currentRequest} <bdi>#{digits(detail.id)}</bdi></th></tr></thead>
                            <tbody>{revisionChanges.map(([key, values]) => (
                                <tr key={key}>
                                    <th scope="row">{labels[key] ?? key}</th>
                                    {[values.original, values.current].map((value, column) => <td key={column}>
                                        {key === 'profile_photo_url' || key === 'cover_photo_url'
                                            ? value ? <a href={value} target="_blank" rel="noreferrer"><img src={value} alt={labels[key]} loading="lazy" /></a> : '—'
                                            : fieldValue(key, value, language)}
                                    </td>)}
                                </tr>
                            ))}</tbody>
                        </table> : <p>{labels.noRevisionChanges}</p>}
                    </section>}
                    <section>
                        <h3>{labels.compare}</h3>
                        <table className="admin-review-compare">
                            <thead><tr><th>{labels.field}</th><th>{labels.approvedValue}</th><th>{labels.proposed}</th></tr></thead>
                            <tbody>
                                {changes.map(([key, change]) => <tr key={key}>
                                    <th scope="row">{labels[key] ?? key}</th>
                                    <td>{fieldValue(key, change.approved, language)}</td>
                                    <td>{fieldValue(key, change.proposed, language)}</td>
                                </tr>)}
                                {photos.map(([key, url]) => <tr key={key}>
                                    <th scope="row">{labels[key]}</th><td>—</td>
                                    <td>{url ? <a href={url} target="_blank" rel="noreferrer" aria-label={labels.openImage + ' · ' + labels[key]}>
                                        <img src={url} alt={labels[key]} loading="lazy" />
                                    </a> : labels.removed}</td>
                                </tr>)}
                            </tbody>
                        </table>
                    </section>
                </>}
            </div>
            {detail && <AdminReviewDecision review={detail} busy={busy} error={actionError} labels={labels} date={date}
                onDecide={onDecide} confirmation={confirmation} />}
        </aside>
    );
}
