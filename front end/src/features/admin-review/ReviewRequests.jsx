import { pageSizePreference } from '../../components/pageSizePreference.js';
import AdminSearchField from '../../components/fields/AdminSearchField';
import ManagementFilters from '../../components/fields/ManagementFilters';
import { ReviewAge } from '../../components/PortalNotices.jsx';
import { TablePagination } from '../../components/table/OwnerTable';
import useRowMotion from '../../components/table/useRowMotion';
import TableState from '../../components/table/TableState';
import Skeleton from '../../components/Skeleton.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { governorates as reviewGovernorates } from '../admin-dashboard/dashboardConfig.js';
import ReviewRequestDetails from './ReviewRequestDetails.jsx';
import { decideReview, loadReview, loadReviews, loadReviewInsurers } from './reviewApi.js';
import { reviewCopy, reviewPharmacy, reviewTypes } from './reviewCopy.js';
import './reviewRequests.css';

const preference = pageSizePreference('admin.review');
const initialFilters = { status: 'pending', type: '', search: '', page: 1 };
const statuses = ['pending', 'decided'];

function useReviewData(key, load) {
    const [result, setResult] = useState(null);
    useEffect(() => {
        if (key === null) return;
        const controller = new AbortController();
        load(controller.signal).then(data => {
            if (!controller.signal.aborted) setResult({ key, data });
        }).catch(error => {
            if (!controller.signal.aborted) setResult({ key, error });
        });
        return () => controller.abort();
    }, [key, load]);
    return result?.key === key ? result : null;
}

export default function ReviewRequests({ language, header, governorate, onClearGovernorate, initialStatus, initialId }) {
    const labels = reviewCopy[language];
    const locale = language === 'ar' ? 'ar-JO' : 'en-JO';
    const digits = value => new Intl.NumberFormat(locale, { useGrouping: false }).format(value);
    const date = value => value ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Asia/Amman' }).format(new Date(value)) : '—';
    const [filters, setFilters] = useState(() => ({ ...initialFilters, per_page: preference.read(), status: initialStatus === 'decided' ? 'decided' : 'pending' }));
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState(() => /^[1-9]\d*$/.test(initialId ?? '') ? { id: Number(initialId) } : null);
    const [expanded, setExpanded] = useState(false);
    const [revision, setRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [decision, setDecision] = useState(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState('');
    const rowButtons = useRef(new Map());
    const scrollPosition = useRef(0);
    const searchField = useRef(null);
    const rows = useRef(null);
    const [pagination, setPagination] = useState(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            const value = search.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
            setFilters(previous => previous.search === value ? previous : { ...previous, search: value, page: 1 });
        }, 220);
        return () => clearTimeout(timer);
    }, [search]);

    const fetchList = useCallback(signal => loadReviews({
        ...filters, type: filters.type || undefined, search: filters.search || undefined, with_counts: 1, governorate: governorate || undefined,
    }, signal), [filters, governorate]);
    const selectedId = selected?.id;
    const fetchDetail = useCallback(signal => loadReview(selectedId, signal), [selectedId]);
    const list = useReviewData(JSON.stringify([filters, revision]), fetchList);
    useRowMotion(rows, list?.data?.data, JSON.stringify(filters));
    const request = useReviewData(selectedId ? selectedId + ':' + detailRevision : null, fetchDetail);
    const meta = list?.data?.meta;
    const detail = decision?.id === selectedId ? decision : request?.data;
    const changed = detail?.changed_fields?.insurer_ids;
    const revised = detail?.resubmission?.changes?.insurer_ids;
    const fetchInsurers = useCallback(signal => loadReviewInsurers([
        ...(changed?.approved ?? []), ...(changed?.proposed ?? []),
        ...(revised?.original ?? []), ...(revised?.current ?? []),
    ].map(Number), signal), [changed, revised]);
    const insurers = useReviewData(changed || revised ? selectedId + ':' + detailRevision : null, fetchInsurers);

    useEffect(() => {
        if (rows.current) rows.current.scrollTop = 0;
    }, [filters]);

    useEffect(() => {
        if (meta) setPagination(meta);
        if (meta && filters.page > meta.last_page) {
            setFilters(previous => ({ ...previous, page: meta.last_page }));
        }
    }, [meta, filters.page]);

    const pageMeta = meta ?? pagination;

    function select(row, keepExpanded = false) {
        const compact = window.matchMedia('(max-width: 1024px)').matches;
        if (compact && row && !selectedId) {
            scrollPosition.current = window.scrollY;
            window.scrollTo(0, 0);
        }
        setSelected(row);
        if (!keepExpanded) setExpanded(false);
        setDecision(null);
        setActionError('');
        setDetailRevision(previous => previous + 1);
        if (!row && selectedId) {
            requestAnimationFrame(() => {
                if (compact) window.scrollTo(0, scrollPosition.current);
                (rowButtons.current.get(selectedId) ?? searchField.current)?.focus({ preventScroll: true });
            });
        }
    }

    function changeFilters(values) {
        setFilters(previous => ({ ...previous, page: 1, ...values }));
        select(null);
    }

    function clearFilters() {
        if (governorate) {
            onClearGovernorate(filters.status);
            return;
        }
        setSearch('');
        changeFilters({ type: '', search: '' });
    }

    async function saveDecision(action, reason) {
        if (busy) return;
        setActionError('');
        setBusy(true);
        try {
            setDecision(await decideReview(selectedId, action, reason));
            setSearch('');
            setFilters(previous => ({ ...previous, status: 'decided', type: '', search: '', page: 1 }));
            setRevision(previous => previous + 1);
        } catch (error) {
            if (error.status === 409) {
                setDetailRevision(previous => previous + 1);
                setRevision(previous => previous + 1);
                setActionError('conflict');
            } else {
                setActionError(error.status === 401 || error.status === 403 || error.status === 419 ? 'accessError' : 'saveError');
            }
        } finally {
            setBusy(false);
        }
    }

    const loadError = (error, fallback) => labels[[401, 403, 419].includes(error.status) ? 'accessError' : fallback];

    return (
        <>
            <main className="admin-panel admin-review-list admin-request-list" aria-labelledby="admin-page-title" data-detail={selected ? (expanded ? 'full' : 'split') : 'none'}
                inert={Boolean(expanded)} >
                <header className="admin-header">
                    {header}
                    {governorate && <div className="admin-review-scope">
                        <span>{language === 'ar' ? 'المحافظة' : 'Governorate'} · <bdi>{reviewGovernorates[governorate]?.[language === 'ar' ? 0 : 1] || governorate}</bdi></span>
                        <button type="button" className="admin-outline" onClick={clearFilters}>{language === 'ar' ? 'إزالة عوامل التصفية' : 'Clear filters'}</button>
                    </div>}
                    <div className="admin-review-filters">
                        <AdminSearchField ref={searchField} language={language} maxLength={120} aria-label={labels.search} placeholder={labels.search} value={search} disabled={busy}
                            onChange={event => { setSearch(event.target.value); select(null); }} />
                        <ManagementFilters language={language}
                            count={Number(Boolean(filters.type)) + Number(filters.status !== 'pending')}
                            onClear={() => changeFilters({ type: '', status: 'pending' })}>
                            <select aria-label={labels.status} value={filters.status} disabled={busy}
                                onChange={event => changeFilters({ status: event.target.value })}>
                                {statuses.map(status => <option key={status} value={status}>
                                    {labels[status]}{list?.data?.status_counts && ' (' + digits(list.data.status_counts[status]) + ')'}
                                </option>)}
                            </select>
                            <select aria-label={labels.type} value={filters.type} disabled={busy} onChange={event => changeFilters({ type: event.target.value })}>
                                <option value="">{labels.allTypes}</option>
                                {reviewTypes.map(type => <option key={type} value={type}>{labels[type]}</option>)}
                            </select>
                        </ManagementFilters>
                    </div>
                </header>
                <div className="portal-table-scroll"><div className="admin-review-columns" aria-hidden="true"><span>{labels.request}</span><span className="review-status-heading">{labels.status}</span><span>{labels.type}</span><span>{labels.submitted}</span></div>
                <div className="admin-review-rows" ref={rows} aria-busy={!list}>
                    {!list && <Skeleton variant="table" label={labels.loading} />}
                    {list?.error && <TableState error errorLabel={loadError(list.error, 'loadError')}
                        onRetry={() => setRevision(previous => previous + 1)} retryLabel={labels.retry} />}
                    {list?.data?.data.map(row => (
                        <button type="button" className="admin-review-row" key={row.id}
                            ref={element => { if (element) rowButtons.current.set(row.id, element); else rowButtons.current.delete(row.id); }}
                            aria-pressed={selectedId === row.id} disabled={busy} onClick={() => select(row)}>
                            <span><strong><bdi>{reviewPharmacy(row, language)}</bdi></strong><br /><span className="review-status-group">
                                <span className="admin-review-badge" data-queue-status data-status={row.status}>{labels[row.status]}</span>
                                {row.revision_of_id && <span className="admin-review-badge admin-review-resubmitted" data-queue-status>{labels.resubmitted}</span>}</span>
                            </span>
                            <span>{labels[row.type]}</span><time dateTime={row.submitted_at}>{date(row.submitted_at)}
                                {row.status === 'pending' && <ReviewAge submitted={row.submitted_at} language={language} />}
                            </time>
                        </button>
                    ))}
                    {list?.data?.data.length === 0 && <TableState emptyLabel={labels.empty}>
                        {(search || filters.type) && <button type="button" className="admin-outline" onClick={clearFilters}>{labels.clear}</button>}
                    </TableState>}
                </div>
                </div>
                {pageMeta && <TablePagination language={language} label={labels.pages} disabled={busy}
                    page={filters.page} pages={pageMeta.last_page} size={filters.per_page}
                    onChange={({ size, page }) => changeFilters(size ? { per_page: preference.save(size) } : { page })} />}
            </main>
            {selected && <ReviewRequestDetails key={selectedId} row={selected} detail={detail} insurers={insurers} expanded={expanded} labels={labels} language={language}
                date={date} busy={busy} loading={!request && !detail} error={(request?.error || insurers?.error) && loadError(request?.error || insurers.error, 'detailError')}
                actionError={labels[actionError]} onToggle={() => setExpanded(previous => !previous)} onClose={() => select(null)}
                onRetry={() => setDetailRevision(previous => previous + 1)} onSelect={select} onDecide={saveDecision} />}
        </>
    );
}
