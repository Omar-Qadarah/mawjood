import { tableSort } from '../../components/table/tableValues.js';
import useAdminRowDetails from '../../hooks/useAdminRowDetails';
import useAdminListFilters, { positiveInt } from '../../hooks/useAdminListFilters';
import { pageSizePreference } from '../../components/pageSizePreference.js';
import TableState from '../../components/table/TableState';
import AdminSearchField from '../../components/fields/AdminSearchField';
import ManagementFilters from '../../components/fields/ManagementFilters';
import { useCallback, useMemo, useRef, useState } from 'react';
import ReservationDateFilter from '../../components/fields/ReservationDateFilter.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminActivityDetails from './AdminActivityDetails.jsx';
import { actorTypes, auditAction, auditActor, auditSubject } from './activityDisplay.js';
import { dateText, validActivityDay } from './activityDates.js';
import '../admin-review/reviewRequests.css';
import './adminActivity.css';

const endpoint = '/admin/activity-log';
const preference = pageSizePreference('admin.activity');

export default function AdminActivity({ pending, language, header, filters, updateFilters, navigate }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const actor = Object.hasOwn(actorTypes, filters.actor) ? filters.actor : '';
    const action = (filters.action ?? '').slice(0, 60);
    const from = validActivityDay(filters.from);
    const to = validActivityDay(filters.to);
    const period = [from, to].filter(Boolean).map(value => dateText(value, language)).join(' – ');
    const { sort, direction, order } = tableSort(filters, ['activity', 'actor', 'when']);
    const page = positiveInt(filters.page, 1);
    const size = preference.read(filters.per_page);
    const id = positiveInt(filters.id, 0);
    const savedSearch = (filters.search ?? '').slice(0, 150);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const rows = useRef(null);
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

    const { search, clearFilters, resetSearch, typeSearch, change, changeTable, pageCount } = useAdminListFilters({
        preference, savedSearch, snapshot, page, pages, rows, updateFilters, setExpandedId,
    });

    const { openRow, closeDetail, rowRef } = useAdminRowDetails({
        id, snapshot, updateFilters, resetSearch, setExpandedId, fallback: searchInput,
    });

    const renderRow = useCallback(row => <button type="button" className="admin-review-row admin-activity-row" key={row.id} aria-pressed={id === row.id}
        onClick={() => openRow(row.id)} ref={rowRef(row.id)}>
        <span><strong>{auditAction(row, language)}</strong><small><bdi>{auditSubject(row, language)}</bdi></small></span>
        <span><bdi>{auditActor(row, language)}</bdi></span>
        <span><bdi>{dateText(row.created_at, language, true)}</bdi></span>
    </button>, [id, language, openRow, rowRef]);

    const columns = [['activity', t('الإجراء', 'Action')], ['actor', t('المنفّذ', 'Actor')], ['when', t('التاريخ والوقت', 'Date and time')]];
    return <>
        <main className="admin-panel admin-review-list admin-activity-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={expanded}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-activity-filters">
                    <AdminSearchField ref={searchInput} language={language} value={search} maxLength={150}
                        aria-label={t('ابحث بالإجراء أو السجل أو اسم المنفّذ', 'Search by action, record or actor')}
                        placeholder={t('ابحث بالإجراء أو السجل أو اسم المنفّذ', 'Search by action, record or actor')}
                        onChange={event => typeSearch(event.target.value)} />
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
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order, query: savedSearch }}
                items={items} pagination={{ pages: pageCount }} rowsRef={rows}
                busy={list.loading} resultsLabel={t('نتائج سجل النشاط', 'Activity results')}
                onChange={changeTable}
                renderRow={renderRow}
                empty={<TableState loading={list.loading} loadingLabel={t('جارٍ تحميل سجل النشاط…', 'Loading activity…')}
                    error={list.error} errorLabel={t('تعذّر تحميل سجل النشاط.', 'Could not load activity.')}
                    onRetry={() => setListRevision(value => value + 1)} retryLabel={t('إعادة المحاولة', 'Try again')}
                    emptyLabel={t('لا توجد إجراءات مطابقة.', 'No activity matches your filters.')}>
                    {(savedSearch || actor || action || from || to) && <button className="admin-outline" type="button" onClick={() => clearFilters({ action: '', actor: '', from: '', to: '' })}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}
                </TableState>} />
        </main>
        {id > 0 && <AdminActivityDetails key={id} id={id} row={items.find(row => row.id === id)} result={detail}
            language={language} expanded={expanded} navigate={navigate} onClose={closeDetail}
            onExpand={() => setExpandedId(expanded ? 0 : id)} onRetry={() => setDetailRevision(value => value + 1)} />}
    </>;
}

