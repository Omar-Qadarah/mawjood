import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import ReservationDateFilter from '../../components/fields/ReservationDateFilter.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminActivityDetails from './AdminActivityDetails.jsx';
import { actorTypes, auditAction, auditActor, auditSubject } from './activityDisplay.js';
import { dateText, validActivityDay } from './activityDates.js';
import '../admin-review/reviewRequests.css';
import './adminActivity.css';

const endpoint = '/admin/activity-log';
const narrowScreen = () => window.matchMedia('(max-width: 1024px)').matches;
const positiveInt = (raw, fallback) => {
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
};

export default function AdminActivity({ pending, language, header, filters, updateFilters, navigate }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const actor = Object.hasOwn(actorTypes, filters.actor) ? filters.actor : '';
    const action = (filters.action ?? '').slice(0, 60);
    const from = validActivityDay(filters.from);
    const to = validActivityDay(filters.to);
    const period = [from, to].filter(Boolean).map(value => dateText(value, language)).join(' – ');
    const sort = ['activity', 'actor', 'when'].includes(filters.sort) ? filters.sort : '';
    const direction = sort ? filters.direction === 'desc' ? 'desc' : 'asc' : '';
    const page = positiveInt(filters.page, 1);
    const size = [10, 20, 50, 100].includes(Number(filters.per_page)) ? Number(filters.per_page) : 10;
    const id = positiveInt(filters.id, 0);
    const savedSearch = (filters.search ?? '').slice(0, 150);
    const [search, setSearch] = useState(savedSearch);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [previousPages, setPreviousPages] = useState(1);
    const rows = useRef(null);
    const rowButtons = useRef(new Map());
    const searchTimer = useRef(null);
    const mobileScroll = useRef(0);
    const actionOptions = useRef({ actions: [], action_labels: {} });
    const searchInput = useRef(null);
    const snapshot = useRef(null);
    snapshot.current = { search: savedSearch, action, actor, from, to, sort, direction, id: id || '',
        page: page > 1 ? page : '', per_page: size === 10 ? '' : size };

    const query = useMemo(() => ({ search: savedSearch || undefined, action: action || undefined, actor: actor || undefined, from: from || undefined, to: to || undefined,
        sort: sort || undefined, direction: direction || undefined, page, per_page: size }), [savedSearch, action, actor, from, to, sort, direction, page, size]);
    const list = useAdminResource(endpoint, query, listRevision, pending);
    const detail = useAdminResource(id ? endpoint + '/' + id : null, undefined, detailRevision);
    const items = list.data?.data ?? [];
    if (list.data?.filters) actionOptions.current = list.data.filters;
    const { actions, action_labels: labels } = actionOptions.current;
    const pages = list.data?.meta?.last_page;
    const expanded = Boolean(id && expandedId === id);

    useEffect(() => {
        setSearch(savedSearch);
        return () => clearTimeout(searchTimer.current);
    }, [savedSearch]);

    useEffect(() => {
        if (!pages) return;
        setPreviousPages(pages);
        if (page > pages) updateFilters({ ...snapshot.current, page: pages > 1 ? pages : '' }, true);
    }, [pages, page, updateFilters]);

    function change(patch) {
        clearTimeout(searchTimer.current);
        setExpandedId(0);
        if (rows.current) rows.current.scrollTop = 0;
        updateFilters({ ...snapshot.current, search: search.trim(), page: '', id: '', ...patch }, true);
    }

    function typeSearch(value) {
        setSearch(value);
        clearTimeout(searchTimer.current);
        if (value.trim() !== savedSearch) searchTimer.current = setTimeout(() => change({ search: value.trim() }), 220);
    }

    const openRow = useCallback(rowId => {
        clearTimeout(searchTimer.current);
        setSearch(savedSearch);
        setExpandedId(0);
        if (narrowScreen()) mobileScroll.current = window.scrollY;
        updateFilters({ ...snapshot.current, id: rowId });
        if (narrowScreen()) window.scrollTo(0, 0);
    }, [savedSearch, updateFilters]);

    function closeDetail() {
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: '' }, true);
        requestAnimationFrame(() => {
            if (narrowScreen()) window.scrollTo(0, mobileScroll.current);
            (rowButtons.current.get(id) ?? searchInput.current)?.focus({ preventScroll: true });
        });
    }

    const renderRow = useCallback(row => <button type="button" className="admin-review-row admin-activity-row" key={row.id} aria-pressed={id === row.id}
        onClick={() => openRow(row.id)} ref={element => {
            if (element) rowButtons.current.set(row.id, element);
            else rowButtons.current.delete(row.id);
        }}>
        <span><strong>{auditAction(row, language)}</strong><small><bdi>{auditSubject(row, language)}</bdi></small></span>
        <span><bdi>{auditActor(row, language)}</bdi></span>
        <span><bdi>{dateText(row.created_at, language, true)}</bdi></span>
    </button>, [id, language, openRow]);

    const columns = [['activity', t('الإجراء', 'Action')], ['actor', t('المنفّذ', 'Actor')], ['when', t('التاريخ والوقت', 'Date and time')]];
    return <>
        <main className="admin-panel admin-review-list admin-activity-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={expanded}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-activity-filters">
                    <label className="admin-review-search"><AdminIcon name="search" />
                        <ManagementSearchInput ref={searchInput} language={language} value={search} maxLength={150}
                            aria-label={t('ابحث بالإجراء أو السجل أو اسم المنفّذ', 'Search by action, record or actor')}
                            placeholder={t('ابحث بالإجراء أو السجل أو اسم المنفّذ', 'Search by action, record or actor')}
                            onChange={event => typeSearch(event.target.value)} />
                    </label>
                    <ReservationDateFilter language={language} from={from} to={to} onChange={change}
                        anchorDate={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Amman' }).format(new Date())} />
                    <ManagementFilters language={language} className="admin-activity-selects"
                        count={[action, actor].filter(Boolean).length} onClear={() => change({ action: '', actor: '' })}>
                        <select value={action} aria-label={t('نوع الإجراء', 'Action type')} onChange={event => change({ action: event.target.value })}>
                            <option value="">{t('كل الإجراءات', 'All actions')}</option>
                            {action && !actions.includes(action) && <option value={action}>{auditAction({ action }, language)}</option>}
                            {actions.map(key => <option key={key} value={key}>{auditAction({ action: key, action_label: labels?.[key] }, language)}</option>)}
                        </select>
                        <select value={actor} aria-label={t('نوع المنفّذ', 'Actor type')} onChange={event => change({ actor: event.target.value })}>
                            <option value="">{t('كل المنفّذين', 'All actors')}</option>
                            {Object.entries(actorTypes).map(([key, copy]) => <option key={key} value={key}>{t(...copy)}</option>)}
                        </select>
                    </ManagementFilters>
                </div>
                {period && <div className="admin-activity-period"><bdi>{period}</bdi></div>}
            </header>
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order: direction === 'desc' ? -1 : direction ? 1 : 0, query: savedSearch }}
                items={items} pagination={{ pages: pages ?? Math.max(page, previousPages) }} rowsRef={rows}
                busy={list.loading} resultsLabel={t('نتائج سجل النشاط', 'Activity results')}
                onChange={values => change({
                    page: values.page > 1 ? values.page : '',
                    ...(values.size ? { per_page: values.size === 10 ? '' : values.size } : {}),
                    ...(values.sort ? { sort: values.order ? values.sort : '', direction: values.order > 0 ? 'asc' : values.order < 0 ? 'desc' : '' } : {}),
                })}
                renderRow={renderRow}
                empty={<div className="admin-review-empty">{list.loading
                    ? <Skeleton variant="table" label={t('جارٍ تحميل سجل النشاط…', 'Loading activity…')} />
                    : list.error
                        ? <><Toast error>{t('تعذّر تحميل سجل النشاط.', 'Could not load activity.')}</Toast>
                            <button className="admin-outline" type="button" onClick={() => setListRevision(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></>
                        : <><p role="status">{t('لا توجد إجراءات مطابقة.', 'No activity matches your filters.')}</p>
                            {(savedSearch || actor || action || from || to) && <button className="admin-outline" type="button" onClick={() => {
                                setSearch('');
                                change({ search: '', action: '', actor: '', from: '', to: '' });
                            }}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}</>}</div>} />
        </main>
        {id > 0 && <AdminActivityDetails key={id} id={id} row={items.find(row => row.id === id)} result={detail}
            language={language} expanded={expanded} navigate={navigate} onClose={closeDetail}
            onExpand={() => setExpandedId(expanded ? 0 : id)} onRetry={() => setDetailRevision(value => value + 1)} />}
    </>;
}

