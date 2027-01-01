import { tableSort } from '../../components/table/tableValues.js';
import useAdminRowDetails from '../../hooks/useAdminRowDetails';
import useAdminListFilters, { positiveInt } from '../../hooks/useAdminListFilters';
import { pageSizePreference } from '../../components/pageSizePreference.js';
import TableState from '../../components/table/TableState';
import AdminSearchField from '../../components/fields/AdminSearchField';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminInsurerDetails from './AdminInsurerDetails.jsx';
import { insurerDisplayName } from './insurerNames.js';
import '../admin-review/reviewRequests.css';
import './adminInsurance.css';

const InsurerEditor = lazy(() => import('./AdminInsurerEditor.jsx'));
const endpoint = '/admin/insurance-companies';
const preference = pageSizePreference('admin.insurance');

export default function AdminInsurance({ pending, language, header, filters, updateFilters }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const statusLabel = row => row.is_active ? t('نشطة', 'Active') : t('غير نشطة', 'Inactive');
    const status = ['active', 'inactive'].includes(filters.status) ? filters.status : '';
    const { sort, direction, order } = tableSort(filters, ['name', 'status']);
    const page = positiveInt(filters.page, 1);
    const size = preference.read(filters.per_page);
    const id = positiveInt(filters.id, 0);
    const savedSearch = (filters.search ?? '').slice(0, 120);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [editor, setEditor] = useState(null);
    const [savedNotice, setSavedNotice] = useState(null);
    const trigger = useRef(null);
    const rows = useRef(null);
    const snapshot = useRef(null);
    snapshot.current = { search: savedSearch, status, sort, direction, id: id || '',
        page: page > 1 ? page : '', per_page: size === 10 ? '' : size };

    const query = useMemo(() => ({ search: savedSearch || undefined, status: status || undefined,
        sort: sort === 'name' ? 'name_' + language : sort || undefined, direction: direction || undefined,
        page, per_page: size }), [savedSearch, status, sort, direction, language, page, size]);
    const list = useAdminResource(endpoint, query, listRevision, pending);
    const detail = useAdminResource(id ? endpoint + '/' + id : null, undefined, detailRevision);
    const items = list.data?.data ?? [];
    const pages = list.data?.last_page;
    const expanded = Boolean(id && expandedId === id);

    const { search, clearFilters, resetSearch, typeSearch, change, changeTable, pageCount } = useAdminListFilters({
        preference, savedSearch, snapshot, page, pages, rows, updateFilters, setExpandedId,
    });

    const { openRow, closeDetail, rowRef } = useAdminRowDetails({
        id, snapshot, updateFilters, resetSearch, setExpandedId,
    });

    function openEditor(event, item) {
        resetSearch();
        trigger.current = event.currentTarget;
        setEditor({ item });
        setSavedNotice(null);
    }

    function closeEditor() {
        setEditor(null);
        requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
    }

    function saved(item, editing) {
        setEditor(null);
        setSavedNotice(editing ? 'updated' : 'created');
        setListRevision(value => value + 1);
        setDetailRevision(value => value + 1);
        if (editing) {
            requestAnimationFrame(() => document.getElementById('admin-insurer-title')?.focus({ preventScroll: true }));
        } else {
            openRow(item.id, { page: '',
                status: status && status !== (item.is_active ? 'active' : 'inactive') ? '' : status,
                search: '',
            });
        }
    }

    const columns = [['name', t('شركة التأمين', 'Insurance company')], ['status', t('الحالة', 'Status')]];
    return <>
        <main className="admin-panel admin-review-list admin-insurance-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={expanded}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-insurance-filters">
                    <AdminSearchField language={language} value={search} maxLength={120} aria-label={t('ابحث باسم شركة التأمين', 'Search by insurance company')}
                        placeholder={t('ابحث باسم شركة التأمين', 'Search by insurance company')} onChange={event => typeSearch(event.target.value)} />
                    <button type="button" className="admin-outline admin-insurer-save admin-insurance-add"
                        aria-label={t('إضافة شركة تأمين', 'Add insurance company')} title={t('إضافة شركة تأمين', 'Add insurance company')}
                        aria-haspopup="dialog" onClick={event => openEditor(event, null)}><AdminIcon name="plus" /></button>
                    <ManagementFilters language={language}
                        count={[status].filter(Boolean).length} onClear={() => change({ status: '' })}>
                        <select value={status} aria-label={t('حالة الشركة', 'Company status')} onChange={event => change({ status: event.target.value })}>
                            <option value="">{t('كل الحالات', 'All statuses')}</option>
                            <option value="active">{t('نشطة', 'Active')}</option>
                            <option value="inactive">{t('غير نشطة', 'Inactive')}</option>
                        </select>
                    </ManagementFilters>
                </div>
            </header>
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order, query: savedSearch }}
                items={items} pagination={{ pages: pageCount }} rowsRef={rows}
                busy={list.loading} resultsLabel={t('نتائج شركات التأمين', 'Insurance company results')}
                onChange={changeTable}
                renderRow={row => <button type="button" className="admin-review-row admin-insurance-row" key={row.id} aria-pressed={id === row.id}
                    onClick={() => openRow(row.id)} ref={rowRef(row.id)}>
                    <span><strong><bdi>{insurerDisplayName(row, language)}</bdi></strong></span>
                    <span className="admin-review-badge" data-status={row.is_active ? 'active' : 'inactive'}>{statusLabel(row)}</span>
                </button>}
                empty={<TableState loading={list.loading} loadingLabel={t('جارٍ تحميل شركات التأمين…', 'Loading insurance companies…')}
                    error={list.error} errorLabel={t('تعذّر تحميل شركات التأمين.', 'Could not load insurance companies.')}
                    onRetry={() => setListRevision(value => value + 1)} retryLabel={t('إعادة المحاولة', 'Try again')}
                    emptyLabel={t('لا توجد شركات تأمين مطابقة.', 'No insurance companies match.')}>
                    {(savedSearch || status) && <button className="admin-outline" type="button" onClick={() => clearFilters({ status: '' })}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}
                </TableState>} />
        </main>
        {id > 0 && <AdminInsurerDetails key={id} id={id} row={items.find(row => row.id === id)} result={detail}
            language={language} expanded={expanded} statusLabel={statusLabel} onClose={closeDetail}
            onExpand={() => setExpandedId(expanded ? 0 : id)} onRetry={() => setDetailRevision(value => value + 1)} onEdit={openEditor} />}
        {savedNotice && <Toast>{savedNotice === 'created'
            ? t('تمت إضافة شركة التأمين.', 'Insurance company added.')
            : t('تم حفظ بيانات الشركة.', 'Company details saved.')}</Toast>}
        {editor && <Suspense fallback={<span role="status" className="admin-insurance-announcement">{t('جارٍ فتح النافذة…', 'Opening dialog…')}</span>}>
            <InsurerEditor insurer={editor.item} language={language} onClose={closeEditor} onSaved={saved} />
        </Suspense>}
    </>;
}

