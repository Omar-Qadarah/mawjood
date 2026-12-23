import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminCustomerDetails from './AdminCustomerDetails.jsx';
import { customerStatus, customerStatuses, customerStatusText, formatCustomerDate } from './customerDisplay.js';
import '../admin-review/reviewRequests.css';
import './adminCustomers.css';

const CustomerEditor = lazy(() => import('./AdminCustomerEditor.jsx'));
const endpoint = '/admin/customers';
const narrowScreen = () => window.matchMedia('(max-width: 1024px)').matches;
const positiveInt = (raw, fallback) => {
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
};

export default function AdminCustomers({ language, header, filters, updateFilters }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const status = Object.hasOwn(customerStatuses, filters.status) ? filters.status : '';
    const sort = ['name', 'email', 'joined', 'status'].includes(filters.sort) ? filters.sort : '';
    const direction = sort ? filters.direction === 'desc' ? 'desc' : 'asc' : '';
    const page = positiveInt(filters.page, 1);
    const size = [10, 20, 50, 100].includes(Number(filters.per_page)) ? Number(filters.per_page) : 10;
    const id = positiveInt(filters.id, 0);
    const savedSearch = (filters.search ?? '').slice(0, 100);
    const [search, setSearch] = useState(savedSearch);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [previousPages, setPreviousPages] = useState(1);
    const [editor, setEditor] = useState(null);
    const [notice, setNotice] = useState(null);
    const editorTrigger = useRef(null);
    const addTrigger = useRef(null);
    const rows = useRef(null);
    const rowButtons = useRef(new Map());
    const searchTimer = useRef(null);
    const mobileScroll = useRef(0);
    const snapshot = useRef(null);
    snapshot.current = { search: savedSearch, status, sort, direction, id: id || '',
        page: page > 1 ? page : '', per_page: size === 10 ? '' : size };

    const query = useMemo(() => ({ search: savedSearch || undefined, status: status || undefined,
        sort: sort || undefined, direction: direction || undefined, page, per_page: size }), [savedSearch, status, sort, direction, page, size]);
    const list = useAdminResource(endpoint, query, listRevision);
    const detail = useAdminResource(id ? endpoint + '/' + id : null, undefined, detailRevision);
    const items = list.data?.data ?? [];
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

    function openRow(rowId) {
        clearTimeout(searchTimer.current);
        setSearch(savedSearch);
        setExpandedId(0);
        if (narrowScreen()) mobileScroll.current = window.scrollY;
        updateFilters({ ...snapshot.current, id: rowId });
        if (narrowScreen()) window.scrollTo(0, 0);
    }

    function closeDetail() {
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: '' }, true);
        requestAnimationFrame(() => {
            if (narrowScreen()) window.scrollTo(0, mobileScroll.current);
            (rowButtons.current.get(id) ?? addTrigger.current)?.focus({ preventScroll: true });
        });
    }

    function openEditor(event, customer) {
        clearTimeout(searchTimer.current);
        setSearch(savedSearch);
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

        setExpandedId(0);
        if (narrowScreen()) mobileScroll.current = window.scrollY;
        updateFilters({ ...snapshot.current, id: customer.id, page: '', search: '',
            status: status && status !== customerStatus(customer) ? '' : status });
        if (narrowScreen()) window.scrollTo(0, 0);
    }

    const columns = [['name', t('العميل', 'Customer')], ['email', t('البريد الإلكتروني', 'Email')],
        ['joined', t('تاريخ التسجيل', 'Date joined')], ['status', t('الحالة', 'Status')]];
    return <>
        <main className="admin-panel admin-review-list admin-customer-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={expanded}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-customer-filters">
                    <label className="admin-review-search"><AdminIcon name="search" />
                        <ManagementSearchInput language={language} value={search} maxLength={100} aria-label={t('ابحث بالاسم أو البريد الإلكتروني', 'Search by name or email')}
                            placeholder={t('ابحث بالاسم أو البريد الإلكتروني', 'Search by name or email')} onChange={event => typeSearch(event.target.value)} />
                    </label>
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
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order: direction === 'desc' ? -1 : direction ? 1 : 0, query: savedSearch }}
                items={items} pagination={{ pages: pages ?? Math.max(page, previousPages) }} rowsRef={rows}
                busy={list.loading} resultsLabel={t('نتائج العملاء', 'Customer results')}
                onChange={values => change({
                    page: values.page > 1 ? values.page : '',
                    ...(values.size ? { per_page: values.size === 10 ? '' : values.size } : {}),
                    ...(values.sort ? { sort: values.order ? values.sort : '', direction: values.order > 0 ? 'asc' : values.order < 0 ? 'desc' : '' } : {}),
                })}
                renderRow={row => <button type="button" className="admin-review-row admin-customer-row" key={row.id} aria-pressed={id === row.id}
                    onClick={() => openRow(row.id)} ref={element => {
                        if (element) rowButtons.current.set(row.id, element);
                        else rowButtons.current.delete(row.id);
                    }}>
                    <span><strong><bdi>{row.anonymized_at ? t('عميل مجهول الهوية', 'Anonymized customer') : row.name}</bdi></strong></span>
                    <span><bdi>{displayEmail(row.email)}</bdi></span>
                    <span><bdi>{formatCustomerDate(row.created_at, language)}</bdi></span>
                    <span className="admin-review-badge" data-status={customerStatus(row)}>{customerStatusText(customerStatus(row), language)}</span>
                </button>}
                empty={<div className="admin-review-empty">{list.loading
                    ? <Skeleton variant="table" label={t('جارٍ تحميل حسابات العملاء…', 'Loading customer accounts…')} />
                    : list.error
                        ? <><Toast error>{t('تعذّر تحميل حسابات العملاء.', 'Could not load customer accounts.')}</Toast>
                            <button className="admin-outline" type="button" onClick={() => setListRevision(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></>
                        : <><p role="status">{t('لا توجد حسابات عملاء مطابقة.', 'No customer accounts match.')}</p>
                            {(savedSearch || status) && <button className="admin-outline" type="button" onClick={() => {
                                setSearch('');
                                change({ search: '', status: '' });
                            }}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}</>}</div>} />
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

