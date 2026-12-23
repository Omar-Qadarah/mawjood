import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import { DeadlineNotice } from '../../components/PortalNotices.jsx';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import ReservationWeek, { AgendaRows } from '../reservations/ReservationWeek.jsx';
import SchedulePeriod from '../reservations/SchedulePeriod.jsx';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import ReservationDateFilter from '../../components/fields/ReservationDateFilter.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import PaymentFilter, { paymentFilter } from '../reservations/PaymentFilter.jsx';
import ReservationPaymentBadge from '../reservations/ReservationPaymentBadge.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import { citiesByRegion, nameFor, regionLabel } from '../pharmacies/pharmacyData.js';
import AdminReservationDetails from './AdminReservationDetails.jsx';
import AdminBookerDetails from './AdminBookerDetails.jsx';
import { reservationDate, reservationId, reservationStatuses, reservationStatusText, validDay } from './reservationDisplay.js';
import '../admin-review/reviewRequests.css';
import './adminReservations.css';

const endpoint = '/admin/reservations';
const narrowScreen = () => window.matchMedia('(max-width: 1024px)').matches;

export default function AdminReservations({ language, header, filters, updateFilters, navigate, today = false }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const bookers = !today && filters.view === 'bookers';
    const weekly = today && filters.period !== 'today';
    const day = weekly ? validDay(filters.day) : '';
    const time = new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { timeStyle: 'short', timeZone: 'Asia/Amman' });
    const statuses = today ? ['pending', 'confirmed', 'completed', 'expired'] : Object.keys(reservationStatuses);
    const sortFields = bookers ? ['name', 'latest', 'count'] : ['reservation', 'pharmacy', 'booked_at', 'status', 'payment'];
    const status = statuses.includes(filters.status) ? filters.status : '';
    const governorate = Object.hasOwn(citiesByRegion, filters.governorate) ? filters.governorate : '';
    const pharmacyId = reservationId(filters.pharmacy_id);
    const customerId = today ? 0 : reservationId(filters.customer_id);
    const from = today ? '' : validDay(filters.from);
    const to = today ? '' : validDay(filters.to);
    const dateBasis = !today && filters.date_basis === 'completed' ? 'completed' : '';
    const deadline = !today && filters.deadline === 'upcoming' ? 'upcoming' : '';
    const payment = today ? '' : paymentFilter(filters.payment);
    const fees = !today && filters.has_service_fee === '1';
    const sort = (!today || filters.sort !== 'payment') && sortFields.includes(filters.sort) ? filters.sort : '';
    const direction = sort ? filters.direction === 'desc' ? 'desc' : 'asc' : '';
    const page = reservationId(filters.page) || 1;
    const size = [10, 20, 50, 100].includes(Number(filters.per_page)) ? Number(filters.per_page) : 10;
    const id = reservationId(filters.id);
    const savedSearch = (filters.search ?? '').slice(0, 150);
    const [search, setSearch] = useState(savedSearch);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [siteRevision, retrySites] = useState(0);
    const previousPages = useRef(1);
    const rows = useRef(null);
    const rowButtons = useRef(new Map());
    const searchInput = useRef(null);
    const searchTimer = useRef(null);
    const mobileScroll = useRef(0);
    const alertTrigger = useRef(null);
    const snapshot = useRef(null);
    snapshot.current = { payment, period: today && !weekly ? 'today' : '', day, search: savedSearch, status, governorate, pharmacy_id: pharmacyId || '', from, to, date_basis: dateBasis,
        deadline, has_service_fee: fees ? '1' : '', view: bookers ? 'bookers' : '', customer_id: customerId || '',
        sort, direction, id: id || '', page: page > 1 ? page : '', per_page: size === 10 ? '' : size };

    const scope = useMemo(() => ({
        payment: payment || undefined, status: status || undefined, governorate: governorate || undefined, pharmacy_id: pharmacyId || undefined,
        from: from || undefined, to: to || undefined, date_basis: dateBasis || undefined, deadline: deadline || undefined,
        has_service_fee: fees ? 1 : undefined, search: savedSearch || undefined,
    }), [payment, status, governorate, pharmacyId, from, to, dateBasis, deadline, fees, savedSearch]);
    const query = useMemo(() => ({ ...scope, view: today ? 'week' : bookers ? 'bookers' : undefined, day: day || undefined, customer_id: customerId || undefined,
        sort: sort === 'pharmacy' && language === 'ar' ? 'pharmacy_ar' : sort || undefined,
        direction: direction || undefined, page, per_page: size,
    }), [scope, today, day, bookers, customerId, sort, direction, language, page, size]);
    const list = useAdminResource(endpoint, query, listRevision);
    const detail = useAdminResource(id && !bookers ? endpoint + '/' + id : null, undefined, detailRevision);
    // Prioritize the rows and skip the secondary lookup on a quick departure.
    const [loadSites, setLoadSites] = useState(Boolean(pharmacyId));
    useEffect(() => {
        if (loadSites || list.loading) return;
        const timer = setTimeout(() => setLoadSites(true), 180);
        return () => clearTimeout(timer);
    }, [loadSites, list.loading]);
    const sites = useAdminResource(loadSites || pharmacyId ? '/admin/pharmacy-sites?view=options' : null, undefined, siteRevision);
    const items = list.data?.data ?? [];
    const pharmacyRows = sites.data?.data ?? [];
    const pharmacies = pharmacyRows.filter(item => !governorate || item.governorate === governorate);
    const selectedPharmacy = pharmacyRows.find(item => item.id === pharmacyId);
    const pages = list.data?.meta?.last_page;
    const expanded = Boolean(id && expandedId === id);
    const row = items.find(item => item.id === id);

    useEffect(() => {
        setSearch(savedSearch);
        return () => clearTimeout(searchTimer.current);
    }, [savedSearch]);

    useEffect(() => {
        if (!pages) return;
        previousPages.current = pages;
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
        alertTrigger.current = document.activeElement?.closest('.agenda-events button');
        if (narrowScreen()) mobileScroll.current = window.scrollY;
        updateFilters({ ...snapshot.current, id: rowId });
        if (narrowScreen()) window.scrollTo(0, 0);
    }

    function closeDetail() {
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: '' }, true);
        requestAnimationFrame(() => {
            if (narrowScreen()) window.scrollTo(0, mobileScroll.current);
            const trigger = alertTrigger.current?.isConnected ? alertTrigger.current : rowButtons.current.get(id);
            (trigger ?? searchInput.current)?.focus({ preventScroll: true });
        });
    }

    function openBookerReservation(bookingId) {
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: bookingId, customer_id: id, view: '', page: '', sort: '', direction: '' });
        if (narrowScreen()) window.scrollTo(0, 0);
    }

    const columns = today ? [['reservation', t('الحجز', 'Reservation')], ['pharmacy', t('الصيدلية', 'Pharmacy')],
        ['booked_at', t('الوقت', 'Time')], ['status', t('الحالة', 'Status')]] : bookers ? [['name', t('العميل', 'Customer')], ['latest', t('أحدث حجز', 'Latest reservation')], ['count', t('عدد الحجوزات', 'Reservations')]]
        : [['reservation', t('الحجز', 'Reservation')], ['pharmacy', t('الصيدلية', 'Pharmacy')],
            ['booked_at', dateBasis ? t('تاريخ الاستلام', 'Pickup date') : t('تاريخ الحجز', 'Reservation date')],
            ['status', t('الحالة', 'Status')], ['payment', t('الدفع', 'Payment')]];
    const period = [from, to].filter(Boolean).map(value => reservationDate(value, language)).join(' – ');
    const number = new Intl.NumberFormat(t('ar-JO', 'en'));
    const detailControls = { id, row, language, expanded, onClose: closeDetail, onExpand: () => setExpandedId(expanded ? 0 : id) };
    return <>
        <main className="admin-panel admin-review-list admin-reservation-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} data-view={today ? 'today' : bookers ? 'bookers' : 'reservations'}
            data-period={today ? weekly ? 'week' : 'today' : undefined} inert={expanded}>
            <header className="admin-header">
                {header(undefined, today ? <SchedulePeriod language={language} value={weekly ? 'week' : 'today'}
                    onChange={period => change({ period: period === 'today' ? 'today' : '', day: '' })} />
                    : bookers ? t('العملاء الذين حجزوا', 'Customers who booked') : undefined)}
                {list.data?.refund_reviews > 0 && payment !== 'review' && <div role="status" className="admin-reservation-scopes">
                    <button type="button" className="admin-outline" onClick={() => updateFilters({ payment: 'review', pharmacy_id: pharmacyId || '', customer_id: customerId || '' })}>
                        {t('استردادات بحاجة لمراجعة', 'Refunds needing review')} · {list.data.refund_reviews}
                    </button>
                </div>}
                {weekly && <ReservationWeek language={language} result={list} onDay={day => change({ day })}
                    onRetry={() => { change({ day: '' }); setListRevision(value => value + 1); }}>
                    {list.data?.week?.alerts?.length > 0 && <details className="agenda-deadlines">
                        <summary>{t('أقرب مهل الرد والاستلام', 'Reply and pickup deadlines')}</summary>
                        <AgendaRows language={language} items={list.data.week.alerts} alerts onOpen={openRow} />
                    </details>}
                </ReservationWeek>}
                <div className="admin-review-filters admin-reservation-filters">
                    <label className="admin-review-search"><AdminIcon name="search" />
                        <ManagementSearchInput ref={searchInput} language={language} value={search} maxLength={150}
                            aria-label={bookers ? t('ابحث في العملاء والحجوزات', 'Search customers and reservations') : t('ابحث برقم الحجز أو اسم الصيدلية', 'Search by reservation number or pharmacy')}
                            placeholder={bookers ? t('ابحث باسم العميل أو رقم الحجز أو الصيدلية', 'Search by customer, reservation or pharmacy')
                                : t('ابحث برقم الحجز أو اسم الصيدلية', 'Search by reservation number or pharmacy')}
                            onChange={event => typeSearch(event.target.value)} />
                    </label>
                    {!today && <ReservationDateFilter language={language} from={from} to={to} onChange={change}
                        anchorDate={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Amman' }).format(new Date())} />}
                    <ManagementFilters language={language} className="admin-reservation-selects"
                        count={[payment, status, pharmacyId, governorate].filter(Boolean).length} onClear={() => change({ payment: '', status: '', pharmacy_id: '', governorate: '', date_basis: '', has_service_fee: '' })}>
                        {!today && <PaymentFilter aria-label={t('حالة الدفع', 'Payment status')} language={language} value={payment} onChange={change} />}
                        <select value={status} aria-label={t('حالة الحجز', 'Reservation status')}
                            onChange={event => change({ status: event.target.value, date_basis: event.target.value === 'completed' ? dateBasis : '', has_service_fee: '' })}>
                            <option value="">{t('كل الحالات', 'All statuses')}</option>
                            {statuses.map(key => <option key={key} value={key}>{reservationStatusText(key, language)}</option>)}
                        </select>
                        <select value={pharmacyId || ''} aria-label={t('الصيدلية', 'Pharmacy')} disabled={!sites.data}
                            onChange={event => change({ pharmacy_id: event.target.value })}>
                            <option value="">{t('كل الصيدليات', 'All pharmacies')}</option>
                            {pharmacyId > 0 && !pharmacies.some(site => site.id === pharmacyId) &&
                                <option value={pharmacyId}>{nameFor(selectedPharmacy, language) || '#' + pharmacyId}</option>}
                            {pharmacies.map(site => <option key={site.id} value={site.id}>{nameFor(site, language)}</option>)}
                        </select>
                        <select value={governorate} aria-label={t('المحافظة', 'Governorate')} onChange={event => {
                            const next = event.target.value;
                            change({ governorate: next, pharmacy_id: !next || selectedPharmacy?.governorate === next ? pharmacyId || '' : '' });
                        }}>
                            <option value="">{t('كل المحافظات', 'All governorates')}</option>
                            {Object.keys(citiesByRegion).map(key => <option key={key} value={key}>{regionLabel(key, language)}</option>)}
                        </select>
                    </ManagementFilters>
                </div>
                {sites.error && <div className="admin-reservation-scopes">
                    <Toast error>{t('تعذّر تحميل قائمة الصيدليات.', 'Could not load the pharmacy list.')}</Toast>
                    <button type="button" className="admin-outline" onClick={() => retrySites(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
                </div>}
                {(period || dateBasis || deadline || bookers || fees || customerId > 0) && <div className="admin-reservation-scopes">
                    {period && <bdi>{period}</bdi>}
                    {dateBasis && <button type="button" className="admin-outline" onClick={() => change({ date_basis: '', status: '', has_service_fee: '' })}>
                        {t('حسب تاريخ الاستلام', 'By pickup date')} <AdminIcon name="close" /></button>}
                    {deadline && <button type="button" className="admin-outline" onClick={() => change({ deadline: '' })}>
                        {t('المهلة خلال ساعة', 'Due within an hour')} <AdminIcon name="close" /></button>}
                    {bookers && <button type="button" className="admin-outline" onClick={() => change({ view: '', sort: '', direction: '', search: '' })}>
                        {t('عرض الحجوزات', 'Show reservations')} <AdminIcon name="close" /></button>}
                    {fees && <button type="button" className="admin-outline" onClick={() => change({ has_service_fee: '' })}>
                        {t('رسوم الخدمة', 'Service fees')} <AdminIcon name="close" /></button>}
                    {customerId > 0 && <button type="button" className="admin-outline" onClick={() => change({ customer_id: '' })}>
                        {t('حجوزات العميل', 'Customer reservations')} <AdminIcon name="close" /></button>}
                </div>}
            </header>
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order: direction === 'desc' ? -1 : direction ? 1 : 0, query: savedSearch }}
                items={items} pagination={{ pages: pages ?? Math.max(page, previousPages.current) }} rowsRef={rows}
                busy={list.loading} resultsLabel={t('نتائج الحجوزات', 'Reservation results')}
                onChange={values => change({
                    page: values.page > 1 ? values.page : '',
                    ...(values.size ? { per_page: values.size === 10 ? '' : values.size } : {}),
                    ...(values.sort ? { sort: values.order ? values.sort : '', direction: values.order > 0 ? 'asc' : values.order < 0 ? 'desc' : '' } : {}),
                })}
                renderRow={item => <button type="button" className="admin-review-row admin-reservation-row" key={item.id} aria-pressed={id === item.id}
                    onClick={() => openRow(item.id)} ref={element => {
                        if (element) rowButtons.current.set(item.id, element);
                        else rowButtons.current.delete(item.id);
                    }}>
                    {bookers ? <>
                        <span><strong><bdi>{item.anonymized ? t('عميل مجهول الهوية', 'Anonymized customer') : item.name || '#' + item.id}</bdi></strong></span>
                        <span><bdi>{reservationDate(item.last_reserved_at, language)}</bdi></span>
                        <span><bdi>{number.format(item.reservation_count)}</bdi></span>
                    </> : <>
                        <span><strong><bdi className="portal-reservation-code">#{item.id}</bdi></strong></span>
                        <span><bdi>{nameFor(item.pharmacy, language) || '—'}</bdi></span>
                        <span><bdi>{today ? time.format(new Date(item.event_time)) : reservationDate(dateBasis ? item.status_changed_at : item.created_at, language)}</bdi></span>
                        <span className="admin-review-badge" data-status={item.status}>{reservationStatusText(item.status, language)}</span>
                        {!today && <span>{item.payment_status ? <ReservationPaymentBadge status={item.payment_status} refund={item.refund_status} language={language} /> : '—'}</span>}
                        {['pending', 'confirmed'].includes(item.status) && <DeadlineNotice
                            label={item.status === 'pending' ? t('الرد', 'Reply') : t('الاستلام', 'Pickup')}
                            deadline={item.status === 'pending' ? item.response_deadline : item.pickup_deadline} language={language} />}
                    </>}
                </button>}
                empty={<div className="admin-review-empty">{list.loading
                    ? <Skeleton variant="table" label={t('جارٍ تحميل النتائج…', 'Loading results…')} />
                    : list.error
                        ? <><Toast error>{t('تعذّر تحميل الحجوزات.', 'Could not load reservations.')}</Toast>
                            <button className="admin-outline" type="button" onClick={() => setListRevision(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></>
                        : <><p role="status">{t('لا توجد نتائج مطابقة.', 'No results match.')}</p>
                            {(payment || savedSearch || status || governorate || pharmacyId || from || to || deadline || dateBasis || fees || customerId > 0) &&
                                <button className="admin-outline" type="button" onClick={() => {
                                    setSearch('');
                                    change({ payment: '', search: '', status: '', governorate: '', pharmacy_id: '', from: '', to: '', deadline: '', date_basis: '', has_service_fee: '', customer_id: '' });
                                }}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}</>}</div>} />
        </main>
        {id > 0 && (bookers ? <AdminBookerDetails key={'customer-' + id} {...detailControls} scope={scope} onReservation={openBookerReservation} />
            : <AdminReservationDetails key={id} {...detailControls} result={detail} onRetry={() => setDetailRevision(value => value + 1)}
                onCustomer={selected => navigate('customers', { id: selected })} />)}
    </>;
}

