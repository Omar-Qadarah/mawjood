import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import { ReviewAge } from '../../components/PortalNotices.jsx';
import useRowMotion from '../../components/table/useRowMotion';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { governorates as reviewGovernorates } from '../admin-dashboard/dashboardConfig.js';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import ReviewRequestDetails from './ReviewRequestDetails.jsx';
import { decideReview, loadReview, loadReviews } from './reviewApi.js';
import { reviewCopy, reviewPharmacy, reviewTypes } from './reviewCopy.js';
import './reviewRequests.css';

const pageSizes = [10, 20, 50, 100];
const initialFilters = { status: 'pending', type: '', search: '', page: 1, per_page: 10 };
const tabs = ['pending', 'decided'];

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
    const [filters, setFilters] = useState(() => ({ ...initialFilters, status: initialStatus === 'decided' ? 'decided' : 'pending' }));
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
    const [pageEntry, setPageEntry] = useState(null);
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
                    <div className="admin-review-tabs" role="group" aria-label={labels.status}>
                        {tabs.map(status => <button key={status} type="button" disabled={busy} aria-pressed={filters.status === status}
                            onClick={() => changeFilters({ status })}>
                            {labels[status]} {list?.data?.status_counts && <b data-pending={status === 'pending' && list.data.status_counts[status] > 0 || undefined}>{digits(list.data.status_counts[status])}</b>}
                        </button>)}
                    </div>
                    <div className="admin-review-filters">
                        <label className="admin-review-search"><AdminIcon name="search" />
                            <ManagementSearchInput ref={searchField} language={language} maxLength={120} aria-label={labels.search} placeholder={labels.search} value={search} disabled={busy}
                                onChange={event => { setSearch(event.target.value); select(null); }} />
                        </label>
                        <ManagementFilters language={language}
                            count={[filters.type].filter(Boolean).length} onClear={() => changeFilters({ type: '' })}>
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
                    {list?.error && <div className="admin-review-empty">
                        <Toast error>{loadError(list.error, 'loadError')}</Toast>
                        <button type="button" className="admin-outline" onClick={() => setRevision(previous => previous + 1)}>{labels.retry}</button>
                    </div>}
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
                    {list?.data?.data.length === 0 && <div className="admin-review-empty">
                        <p role="status">{labels.empty}</p>
                        {(search || filters.type) && <button type="button" className="admin-outline" onClick={clearFilters}>{labels.clear}</button>}
                    </div>}
                </div>
                </div>
                {pageMeta && (pageMeta.total > 10 || filters.per_page !== 10) && <nav className="admin-review-pagination" aria-label={labels.pages}>
                    <label>{labels.size} <select value={filters.per_page} disabled={busy}
                        onChange={event => changeFilters({ per_page: Number(event.target.value) })}>
                        {pageSizes.map(size => <option key={size} value={size}>{digits(size)}</option>)}
                    </select></label>
                    <div>
                        <button type="button" className="admin-outline" disabled={busy || filters.page === 1}
                            onClick={() => changeFilters({ page: filters.page - 1 })}>{labels.previous}</button>
                        <span dir="ltr"><input type="text" inputMode="numeric" autoComplete="off"
                            aria-label={labels.page} value={pageEntry ?? digits(filters.page)} disabled={busy || pageMeta.last_page === 1}
                            onBlur={() => setPageEntry(null)} onChange={event => {
                                const value = event.target.value;
                                setPageEntry(value);
                                const next = Number(value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15)));
                                if (Number.isInteger(next) && next >= 1 && next <= pageMeta.last_page && next !== filters.page) {
                                    changeFilters({ page: next });
                                }
                            }} /> / {digits(pageMeta.last_page)}</span>
                        <button type="button" className="admin-outline" disabled={busy || filters.page >= pageMeta.last_page}
                            onClick={() => changeFilters({ page: filters.page + 1 })}>{labels.next}</button>
                    </div>
                </nav>}
            </main>
            {selected && <ReviewRequestDetails key={selectedId} row={selected} detail={detail} expanded={expanded} labels={labels} language={language}
                date={date} digits={digits} busy={busy} loading={!request && !detail} error={request?.error && loadError(request.error, 'detailError')}
                actionError={labels[actionError]} onToggle={() => setExpanded(previous => !previous)} onClose={() => select(null)}
                onRetry={() => setDetailRevision(previous => previous + 1)} onSelect={select} onDecide={saveDecision} />}
        </>
    );
}
