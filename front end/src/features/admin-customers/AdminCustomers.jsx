import { tableSort } from '../../components/table/tableValues.js';
import useAdminRowDetails from '../../hooks/useAdminRowDetails';
import useAdminListFilters, { positiveInt } from '../../hooks/useAdminListFilters';
import { pageSizePreference } from '../../components/pageSizePreference.js';
import TableState from '../../components/table/TableState';
import AdminSearchField from '../../components/fields/AdminSearchField';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import { displayEmail } from '../../displayEmail.js';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminCustomerDetails from './AdminCustomerDetails.jsx';
import { customerStatus, customerStatuses, customerStatusText, formatCustomerDate } from './customerDisplay.js';
import '../admin-review/reviewRequests.css';
import './adminCustomers.css';

const CustomerEditor = lazy(() => import('./AdminCustomerEditor.jsx'));
const endpoint = '/admin/customers';
const preference = pageSizePreference('admin.customers');

export default function AdminCustomers({ pending, language, header, filters, updateFilters }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const status = Object.hasOwn(customerStatuses, filters.status) ? filters.status : '';
    const { sort, direction, order } = tableSort(filters, ['name', 'email', 'joined', 'status']);
    const page = positiveInt(filters.page, 1);
    const size = preference.read(filters.per_page);
    const id = positiveInt(filters.id, 0);
    const savedSearch = (filters.search ?? '').slice(0, 100);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [editor, setEditor] = useState(null);
    const [notice, setNotice] = useState(null);
    const editorTrigger = useRef(null);
    const addTrigger = useRef(null);
    const rows = useRef(null);
    const snapshot = useRef(null);
    snapshot.current = { search: savedSearch, status, sort, direction, id: id || '',
        page: page > 1 ? page : '', per_page: size === 10 ? '' : size };

    const query = useMemo(() => ({ search: savedSearch || undefined, status: status || undefined,
        sort: sort || undefined, direction: direction || undefined, page, per_page: size }), [savedSearch, status, sort, direction, page, size]);
    const list = useAdminResource(endpoint, query, listRevision, pending);
    const detail = useAdminResource(id ? endpoint + '/' + id : null, undefined, detailRevision);
    const items = list.data?.data ?? [];
    const pages = list.data?.meta?.last_page;
    const expanded = Boolean(id && expandedId === id);

    const { search, clearFilters, resetSearch, typeSearch, change, changeTable, pageCount } = useAdminListFilters({
        preference, savedSearch, snapshot, page, pages, rows, updateFilters, setExpandedId,
    });

    const { openRow, closeDetail, rowRef } = useAdminRowDetails({
        id, snapshot, updateFilters, resetSearch, setExpandedId, fallback: addTrigger,
    });

    function openEditor(event, customer) {
        resetSearch();
        editorTrigger.current = event.currentTarget;
        setNotice(null);
        setEditor({ customer });
    }

    function closeEditor() {
        setEditor(null);
        requestAnimationFrame(() => editorTrigger.current?.focus({ preventScroll: true }));
    }

    function saved(customer, editing) {
        setEditor(null);
        setNotice(editing ? 'updated' : 'created');
        setListRevision(value => value + 1);
        setDetailRevision(value => value + 1);
        if (editing) {
            requestAnimationFrame(() => document.getElementById('admin-customer-title')?.focus({ preventScroll: true }));
            return;
        }

        openRow(customer.id, { page: '', search: '',
            status: status && status !== customerStatus(customer) ? '' : status });
    }

    const columns = [['name', t('العميل', 'Customer')], ['email', t('البريد الإلكتروني', 'Email')],
        ['joined', t('تاريخ التسجيل', 'Date joined')], ['status', t('الحالة', 'Status')]];
    return <>
        <main className="admin-panel admin-review-list admin-customer-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={expanded}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-customer-filters">
                    <AdminSearchField language={language} value={search} maxLength={100} aria-label={t('ابحث بالاسم أو البريد الإلكتروني', 'Search by name or email')}
                        placeholder={t('ابحث بالاسم أو البريد الإلكتروني', 'Search by name or email')} onChange={event => typeSearch(event.target.value)} />
                    <button type="button" className="admin-outline admin-customer-save admin-customer-add"
                        aria-label={t('إضافة عميل', 'Add customer')} title={t('إضافة عميل', 'Add customer')}
                        aria-haspopup="dialog" ref={addTrigger} onClick={event => openEditor(event, null)}><AdminIcon name="plus" /></button>
                    <ManagementFilters language={language}
                        count={[status].filter(Boolean).length} onClear={() => change({ status: '' })}>
                        <select value={status} aria-label={t('حالة الحساب', 'Account status')} onChange={event => change({ status: event.target.value })}>
                            <option value="">{t('كل الحالات', 'All statuses')}</option>
                            {Object.keys(customerStatuses).map(key => <option key={key} value={key}>{customerStatusText(key, language)}</option>)}
                        </select>
                    </ManagementFilters>
                </div>
            </header>
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order, query: savedSearch }}
                items={items} pagination={{ pages: pageCount }} rowsRef={rows}
                busy={list.loading} resultsLabel={t('نتائج العملاء', 'Customer results')}
                onChange={changeTable}
                renderRow={row => <button type="button" className="admin-review-row admin-customer-row" key={row.id} aria-pressed={id === row.id}
                    onClick={() => openRow(row.id)} ref={rowRef(row.id)}>
                    <span><strong><bdi>{row.anonymized_at ? t('عميل مجهول الهوية', 'Anonymized customer') : row.name}</bdi></strong></span>
                    <span><bdi>{displayEmail(row.email)}</bdi></span>
                    <span><bdi>{formatCustomerDate(row.created_at, language)}</bdi></span>
                    <span className="admin-review-badge" data-status={customerStatus(row)}>{customerStatusText(customerStatus(row), language)}</span>
                </button>}
                empty={<TableState loading={list.loading} loadingLabel={t('جارٍ تحميل حسابات العملاء…', 'Loading customer accounts…')}
                    error={list.error} errorLabel={t('تعذّر تحميل حسابات العملاء.', 'Could not load customer accounts.')}
                    onRetry={() => setListRevision(value => value + 1)} retryLabel={t('إعادة المحاولة', 'Try again')}
                    emptyLabel={t('لا توجد حسابات عملاء مطابقة.', 'No customer accounts match.')}>
                    {(savedSearch || status) && <button className="admin-outline" type="button" onClick={() => clearFilters({ status: '' })}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}
                </TableState>} />
        </main>
        {id > 0 && <AdminCustomerDetails key={id} id={id} row={items.find(row => row.id === id)} result={detail}
            language={language} expanded={expanded} onClose={closeDetail}
            onExpand={() => setExpandedId(expanded ? 0 : id)} onRetry={() => setDetailRevision(value => value + 1)} onEdit={openEditor} />}
        {notice && <Toast>{notice === 'created'
            ? t('تمت إضافة العميل.', 'Customer added.') : t('تم حفظ بيانات العميل.', 'Customer details saved.')}</Toast>}
        {editor && <Suspense fallback={<span className="admin-customer-announcement" role="status">{t('جارٍ فتح النافذة…', 'Opening dialog…')}</span>}>
            <CustomerEditor language={language} customer={editor.customer} onClose={closeEditor} onSaved={saved} />
        </Suspense>}
    </>;
}

