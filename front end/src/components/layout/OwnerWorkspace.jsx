import ManagementSearchInput from '../fields/ManagementSearchInput';
import ManagementFilters from '../fields/ManagementFilters';
import { resumeStock, lastStockItem } from '../../features/inventory/stockInput.js';
import IncomingReservations from '../../features/reservations/IncomingReservations.jsx';
import Toast from '../Toast.jsx';
import wipeTheme from '../../themeWipe.js';
import Skeleton from '../Skeleton.jsx';
import SmartMedicineButton from '../../customer/SmartMedicineButton.jsx';
import '../../styles/owner.css';
import { getSession } from '../../services/auth.js';

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import usePortalPreferences from '../../hooks/usePortalPreferences.js';
import { ammanDate, decideReservation, saveInventory, useOwnedPharmacies, useOwnerRecords, useOwnerDetail } from '../../api/ownerApi.js';
import OwnerLayout from './OwnerLayout.jsx';
import OwnerAgenda from '../../features/reservations/OwnerAgenda.jsx';
import SchedulePeriod from '../../features/reservations/SchedulePeriod.jsx';
import useGlassFeedback from '../../hooks/useGlassFeedback.js';
import { sampleReservations, samplePharmacies } from '../../data/ownerScheduleSamples.js';
import InventoryRow from '../../features/inventory/InventoryRow.jsx';
import { medicineFor, matchesStockFilters, stockQuery } from '../../features/inventory/inventoryFilters.js';
import OwnerReservationRow from '../../features/reservations/OwnerReservationRow.jsx';
import PaymentFilter from '../../features/reservations/PaymentFilter.jsx';
import { matchesReservationQuery, matchesFilters, stockIssue, totalPacks } from '../../features/reservations/ownerReservationFilters.js';
import OwnerPharmaciesLoadBoundary from '../../features/pharmacies/OwnerPharmaciesLoadBoundary.jsx';

import TodayScrollShadows from './OwnerScrollShadows.jsx';

import { normalizeTableText as normalize, sortRows } from '../table/tableValues.js';
import OwnerTable, { ownerTableDefaults } from '../table/OwnerTable.jsx';

import { initialInventory, inventoryStatuses, stockFacts } from '../../data/ownerInventoryData.js';
import { archivePharmacies, archiveReservations, governorates, reservationStatuses } from '../../data/ownerReservationData.js';

const OwnerProfile = lazy(() => import('../../features/profile/OwnerProfile.jsx'));
const OwnerPharmacies = lazy(() => import('../../features/pharmacies/OwnerPharmacies.jsx'));
const OwnerDashboard = lazy(() => import('../../features/dashboard/OwnerDashboard.jsx'));
const TodayReservationDetails = lazy(() => import('../../features/reservations/ReservationDetails.jsx'));
const OwnerInventoryDetails = lazy(() => import('../../features/inventory/InventoryDetails.jsx'));
const InventoryEditor = lazy(() => import('../../features/inventory/InventoryEditor.jsx'));
const OwnerStockMovements = lazy(() => import('../../features/stock-movements/StockMovements.jsx'));
const ReservationDateFilter = lazy(() => import('../fields/ReservationDateFilter.jsx'));

const blankList = ownerTableDefaults;
const blankStockFilters = { pharmacy: '', status: '' };
const stockStorage = 'mawjood.owner.inventory.v1';
const defaultStock = { items: initialInventory, photos: {} };
const blankFilters = { payment: '', pharmacy: '', region: '', status: '', from: '', to: '' };
function readStock() {
    try {
        const saved = JSON.parse(window.localStorage.getItem(stockStorage));
        if (Array.isArray(saved?.items) && saved.photos) return saved;
    } catch {
        // The demo remains available with fresh data when storage is unavailable.
    }
    return defaultStock;
}

export default function OwnerWorkspace({
    initialReservations = sampleReservations, pharmacies = samplePharmacies, onNavigate, screen = 'today',
    medicineId = null, pharmacyId = null, reservationId = null, restoreExpanded = false, live = false,
}) {
    const accountProfile = screen === 'owner-profile';
    const myPharmacies = screen === 'my-pharmacies';
    const dashboard = screen === 'dashboard';
    const archive = screen === 'reservations';
    const inventory = screen === 'inventory';
    const movements = screen === 'stock-history';
    const recordView = archive || inventory || movements;
    const dashboardTarget = useRef(null);
    const [pharmacyShortcut, setPharmacyShortcut] = useState(null);
    const [profileShortcut, setProfileShortcut] = useState(null);
    const [sitesVersion, reloadSites] = useState(0);
    const [account, setAccount] = useState(null);
    const [accountRevision, setAccountRevision] = useState(0);
    const [dashboardShortcut, setDashboardShortcut] = useState(null);
    const [todayRegion, setTodayRegion] = useState('');
    const [period, setPeriod] = useState('week');
    const [priorityPage, setPriorityPage] = useState(0);
    const weekly = screen === 'today' && period === 'week';
    const [movementQuery, setMovementQuery] = useState('');
    const movementReturn = useRef(null);
    const [stock, setStock] = useState(readStock);
    const [stockFilters, setStockFilters] = useState(blankStockFilters);
    const [stockNotice, setStockNotice] = useState('');
    const [stockEdit, setStockEdit] = useState(null);
    const { language, setLanguage, theme, setTheme } = usePortalPreferences({
        defaultLanguage: 'ar',
        defaultTheme: 'dark',
    });
    const switchTheme = event => wipeTheme(event, () => setTheme(theme === 'dark' ? 'light' : 'dark'));
    const [tab, setTab] = useState('confirmed');
    const [list, setList] = useState({ confirmed: blankList, pending: blankList, archive: blankList, inventory: blankList });
    const [filters, setFilters] = useState(blankFilters);
    const [dateRequest, setDateRequest] = useState(0);
    const [expanded, setExpanded] = useState(false);
    const [archiveData, setArchiveData] = useState(archiveReservations);
    const [reservations, setReservations] = useState(initialReservations);
    const [activePharmacy, setActivePharmacy] = useState('');
    const [selected, setSelected] = useState(null);
    const [issuesOnly, setIssuesOnly] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [selectedDocuments, setSelectedDocuments] = useState(null);
    const [loading, setLoading] = useState(true);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [revision, refresh] = useState(0);
    const [detailRevision, refreshDetail] = useState(0);
    const decisionPending = useRef(false);
    const [apiActionError, setApiActionError] = useState('');
    const showGlassFeedback = useGlassFeedback();
    const rows = useRef(null), detailPanel = useRef(null), rowAnchor = useRef(null), agenda = useRef(null);
    const listKey = inventory ? 'inventory' : archive ? 'archive' : tab;
    const state = list[listKey];
    const query = normalize(state.query);
    const t = (ar, en) => language === 'ar' ? ar : en;
    const pageTitle = movements ? t('حركات المخزون', 'Stock movements') : inventory ? t('المخزون', 'Inventory') : archive ? t('الحجوزات', 'Reservations') : t('جدول المتابعة', 'Schedule');
    const digits = new Intl.NumberFormat(language === 'ar' ? 'ar-JO' : 'en', { useGrouping: false }).format;
    useEffect(() => {
        const titles = { dashboard: ['لوحة المعلومات', 'Dashboard'], today: ['جدول المتابعة', 'Schedule'], reservations: ['الحجوزات', 'Reservations'],
            inventory: ['المخزون', 'Inventory'], 'stock-history': ['حركات المخزون', 'Stock movements'],
            'my-pharmacies': ['صيدلياتي', 'My pharmacies'], 'owner-profile': ['ملفي', 'My profile'] };
        document.title = [t('موجود', 'Mawjood'), t(...titles[screen])].join(' · ');
    }, [language, screen]);
    const sites = useOwnedPharmacies(live, sitesVersion);
    const pharmacyOptions = live ? sites.data || [] : (recordView || dashboard ? archivePharmacies : pharmacies);
    const regionOptions = live ? Object.fromEntries(Object.values(governorates).map(region => [
        ({ 'Al Balqa': 'Balqa', 'Ma’an': 'Maan', "Ma'an": 'Maan', 'Tafilah': 'Tafileh' })[region.en] || region.en, region,
    ])) : governorates;
    const windowed = live && (inventory || archive);
    const column = state.order ? state.sort : undefined;
    const labels = column === 'region' ? regionOptions : column === 'status' ? reservationStatuses : null;
    const ranks = labels ? Object.keys(labels).sort((a, b) =>
        labels[a][language].localeCompare(labels[b][language], language)) : undefined;
    const params = {
        term: query || undefined, locale: language, column, ranks,
        descending: state.order < 0 ? 1 : 0,
        ...(column === 'payment' ? { sort: 'payment', direction: state.order < 0 ? 'desc' : 'asc' } : {}),
        ...(inventory ? { availability: stockFilters.status || undefined } : {
            status: filters.status || undefined, governorate: filters.region || undefined,
            from: filters.from || undefined, to: filters.to || undefined,
        }),
    };
    const priorityList = live && weekly && !todayRegion;
    const pagination = priorityList ? { view: 'priorities', page: priorityPage || 1, size: priorityPage ? 10 : 5 }
        : windowed ? { view: 'window', page: state.page, size: state.size, params } : null;
    const listSite = inventory ? stockFilters.pharmacy : archive ? filters.pharmacy : '';
    const records = useOwnerRecords({ pagination, payment: filters.payment, enabled: live && !dashboard && !myPharmacies && !accountProfile, screen, pharmacies: pharmacyOptions, activePharmacy: activePharmacy || listSite, medicineId, revision });
    const paged = windowed && !records.complete;
    const selection = useOwnerDetail({ enabled: live && !movements && !dashboard && !myPharmacies && !accountProfile, inventory, selected, revision: revision + detailRevision });
    const apiError = sites.error || records.error;
    const busy = loading || Boolean(sites.loading || records.loading);
    const inActivePharmacy = item => !activePharmacy || String(item.pharmacyId) === String(activePharmacy);
    const scoped = useMemo(() => inventory || movements ? []
        : live ? records.data || [] : (archive ? archiveData : reservations).filter(inActivePharmacy),
    [inventory, movements, live, records.data, archive, archiveData, reservations, activePharmacy]);
    const regionName = key => regionOptions[key]?.[language] || key || '—';
    const matchesTodayRegion = item => !todayRegion || item.region === todayRegion || item.region === regionOptions[todayRegion]?.en;
    const hasFilters = Object.values(filters).some(Boolean);
    const pickupDay = live && !archive && tab === 'confirmed' && scoped.length ? ammanDate(Date.now()) : null;
    const filtered = useMemo(() => paged ? scoped : scoped.filter(item => {
        if (archive) return matchesFilters(item, filters) && matchesReservationQuery(item, query);
        if (item.state !== tab || !matchesTodayRegion(item)) return false;
        if (pickupDay && item.pickupDate !== pickupDay) return false;
        if (issuesOnly && tab === 'pending' && !stockIssue(item)) return false;
        return matchesReservationQuery(item, query);
    }), [paged, scoped, archive, filters, query, tab, todayRegion, pickupDay, issuesOnly]);
    const sortKeys = {
        reservation: item => item.code || '#' + item.id,
        package: item => item.medicines.map(medicine => medicine.name[language]).join(' '),
        status: item => reservationStatuses[item.state][language], region: item => regionName(item.region), total: item => Number(item.total),
        payment: item => (selection.data?.id === item.id ? selection.data.paymentStatus : item.paymentStatus) || '',
        quantity: totalPacks, deadline: item => tab === 'pending' ? item.minutes : item.pickupMinutes,
    };
    const scopedStock = useMemo(() => inventory || movements
        ? live ? records.data || [] : stock.items.filter(inActivePharmacy) : [],
    [inventory, movements, live, records.data, stock.items, activePharmacy]);
    const names = useMemo(() => new Map(pharmacyOptions.map(site => [String(site.id), site.name[language]])), [pharmacyOptions, language]);
    const pharmacyName = id => names.get(String(id)) || '';
    const visibleStock = useMemo(() => paged ? scopedStock : inventory
        ? scopedStock.filter(item => matchesStockFilters(item, stockFilters) && stockQuery(item, query)) : [],
    [paged, inventory, scopedStock, stockFilters, query]);
    const stockSort = {
        medicine: item => medicineFor(item).name[language] + ' ' + medicineFor(item).pack[language],
        pharmacy: item => pharmacyName(item.pharmacyId),
        available: item => stockFacts(item).available,
    };
    const entries = inventory ? visibleStock : filtered;
    const sorted = useMemo(() => paged ? entries : !state.order && screen === 'today'
        ? [...entries].sort((a, b) => sortKeys.deadline(a) - sortKeys.deadline(b))
        : sortRows(entries, (inventory ? stockSort : sortKeys)[state.sort], state.order, language),
    [paged, entries, inventory, screen, tab, state.sort, state.order, language, names, selection.data]);
    const pages = records.pages ?? Math.max(1, Math.ceil(sorted.length / state.size));
    const page = Math.min(state.page, pages), start = (page - 1) * state.size;
    const visible = paged ? sorted : sorted.slice(start, start + state.size);
    const selectedRow = movements ? null : (inventory ? scopedStock : scoped).find(item => item.id === selected);
    const detail = live && selected ? selection.data : null;
    const current = detail && feedback === 'reviewed'
        ? { ...detail, documents: selectedDocuments }
        : detail || selectedRow;
    const detailOpen = Boolean(current || live && selected && (selection.loading || selection.error));
    const layout = expanded && detailOpen ? 'detail' : detailOpen ? 'split' : 'list';
    const movementItem = movements ? scopedStock.find(item => item.id === medicineId) || (live ? movementReturn.current?.item?.id === medicineId ? movementReturn.current.item : null : null) : null;
    const updateList = changes => setList(previous => ({ ...previous, [listKey]: { ...previous[listKey], ...changes } }));
    useEffect(() => {
        if (priorityList && records.pages && priorityPage > records.pages) setPriorityPage(records.pages);
        if (paged && records.pages && state.page > records.pages) {
            setList(previous => ({ ...previous, [listKey]: { ...previous[listKey], page: records.pages } }));
        }
    }, [records.pages, state.page, listKey, paged, priorityList, priorityPage]);
    const columns = inventory ? [
        ['medicine', t('الدواء', 'Medicine')],
        ['pharmacy', t('الصيدلية', 'Pharmacy')],
        ['available', t('المتاح', 'Available')],
    ] : [
        archive ? ['reservation', t('رقم الحجز', 'Reservation number')] : ['package', t('الحجز والعبوة', 'Reservation')],
        ...(archive ? [
            ['status', t('الحالة', 'Status')],
            ['payment', t('الدفع', 'Payment')],
            ['region', t('المحافظة', 'Governorate')],
            ['total', t('الإجمالي', 'Total')],
        ] : [
            ['quantity', t('الكمية', 'Qty')],
            ['deadline', tab === 'pending' ? t('المتبقّي للرد', 'Respond by') : t('مهلة الاستلام', 'Pickup by')],
        ]),
    ];

    useEffect(() => {
        if (!live) return;
        const controller = new AbortController();
        getSession(controller.signal).then(({ data }) => {
            if (!controller.signal.aborted) setAccount({ user: data });
        }).catch(() => {
            if (!controller.signal.aborted) setAccount({ error: true });
        });
        return () => controller.abort();
    }, [live, accountRevision]);

    const returnMedicine = inventory ? medicineId : null;
    useEffect(() => {
        const anchor = returnMedicine && movementReturn.current?.id === returnMedicine ? movementReturn.current : null;
        const item = returnMedicine && stock.items.find(entry => entry.id === returnMedicine && inActivePharmacy(entry));
        const nextSelection = live ? returnMedicine || (inventory ? lastStockItem() : null) : item?.id;
        const target = screen === 'today' ? dashboardTarget.current : null;
        dashboardTarget.current = null;
        if (screen !== 'dashboard') setDashboardShortcut(null);
        if (screen !== 'my-pharmacies') setPharmacyShortcut(null);
        if (screen !== 'owner-profile') setProfileShortcut(null);
        setPriorityPage(0);
        setPeriod(target ? 'today' : 'week');
        setTodayRegion(target?.region || '');
        if (target) {
            const nextTab = target.tab === 'confirmed' ? 'confirmed' : 'pending';
            setTab(nextTab);
            setIssuesOnly(target.tab === 'blocked');
            setList(previous => ({ ...previous, [nextTab]: { ...previous[nextTab], query: '', page: 1 } }));
        }
        setSelected(target?.id || nextSelection || reservationId || null);
        setExpanded(Boolean(nextSelection && restoreExpanded));
        setMovementQuery('');
        setFeedback(null);
        setDateRequest(0);
        setStockNotice('');
        setStockEdit(null);
        rowAnchor.current = anchor?.list || null;
        if (rows.current) rows.current.scrollTop = 0;
        const restoreScroll = anchor && requestAnimationFrame(() => {
            if (rows.current) rows.current.scrollTop = anchor.list.row;
            if (!window.matchMedia('(max-width: 1024px)').matches) window.scrollTo(0, anchor.list.top);
            else if (detailPanel.current) window.scrollTo(0, Math.max(0, detailPanel.current.offsetTop - 51));
        });
        setLoading(true);
        const timer = window.setTimeout(() => setLoading(false), 155);
        return () => {
            window.clearTimeout(timer);
            if (restoreScroll) cancelAnimationFrame(restoreScroll);
        };
    }, [screen, returnMedicine, reservationId, restoreExpanded]);

    const pendingAdd = useRef(false);
    useEffect(() => {
        if (pendingAdd.current && inventory) openStockEditor('create');
        pendingAdd.current = false;
    }, [screen]);

    function changeFilters(changes) {
        const next = { ...filters, ...changes };
        if (next.region && pharmacyOptions.find(pharmacy => String(pharmacy.id) === next.pharmacy)?.region !== next.region) next.pharmacy = '';
        setFilters(next);
        updateList({ page: 1 });
        if (current && !matchesFilters(current, next)) select(null);
        if (rows.current) rows.current.scrollTop = 0;
    }

    function changeStockFilters(changes) {
        const next = { ...stockFilters, ...changes };
        setStockFilters(next);
        updateList({ page: 1 });
        if (current && !matchesStockFilters(current, next)) select(null);
        if (rows.current) rows.current.scrollTop = 0;
    }

    function openStockHistory(item) {
        movementReturn.current = { id: item.id, item, list: rowAnchor.current || { top: window.scrollY, row: rows.current?.scrollTop || 0 } };
        onNavigate?.('stock-history', { medicineId: item.id, expanded });
    }

    const resumed = useRef(null);
    useEffect(() => {
        if (!live || !inventory) {
            resumed.current = null;
            return;
        }
        if (stockEdit || (selected && detail?.id !== selected) || (!selected && (medicineId || lastStockItem()))) return;
        const target = [activePharmacy, selected].join(':');
        if (resumed.current === target) return;
        resumed.current = target;
        const saved = resumeStock(detail, activePharmacy);
        if (saved) setStockEdit(saved);
    }, [inventory, live, activePharmacy, selected, detail, stockEdit, medicineId]);

    function openStockEditor(kind, item, batch) {
        setStockNotice('');
        const saved = live && resumeStock(item, activePharmacy);
        setStockEdit(saved?.kind === kind && saved.batch?.id === batch?.id ? saved : { kind, item, batch });
    }

    function finishStockEdit() {
        const messages = {
            create: t('تمت إضافة الدواء للمخزون.', 'Medicine added to inventory.'),
            price: t('تم تحديث سعر العبوة.', 'Package price updated.'),
            status: t('تم تحديث إتاحة الدواء للحجز.', 'Booking availability updated.'),
            batch: stockEdit.batch ? t('تم تحديث الدفعة.', 'Batch updated.') : t('تمت إضافة الدفعة.', 'Batch added.'),
            photo: t('تم حفظ صورة الدواء.', 'Medicine photo saved.'),
            'delete-photo': t('تم حذف صورة الدواء.', 'Medicine photo deleted.'),
        };
        setStockNotice(messages[stockEdit.kind]);
        setStockEdit(null);
    }

    async function saveStock(item, photo, requestKey) {
        if (live) {
            const id = await saveInventory({ kind: stockEdit.kind, item, previous: stockEdit.item, batch: stockEdit.batch, photo, requestKey });
            finishStockEdit();
            refresh(value => value + 1);
            if (stockEdit.kind === 'create') {
                setStockFilters(blankStockFilters);
                updateList({ ...blankList, size: state.size });
                select(id);
            }
            return true;
        }
        const previous = stock.items.some(row => row.id === item.id);
        const photos = { ...stock.photos };
        if (photo !== undefined) {
            if (photo) photos[item.medicineId] = photo;
            else delete photos[item.medicineId];
        }
        const next = { items: previous ? stock.items.map(row => row.id === item.id ? item : row) : [item, ...stock.items], photos };
        try {
            window.localStorage.setItem(stockStorage, JSON.stringify(next));
        } catch {
            return false;
        }
        setStock(next);
        finishStockEdit();
        if (!previous) {
            setStockFilters(blankStockFilters);
            updateList({ ...blankList, size: state.size });
            select(item.id);
        }
        return true;
    }

    function changePharmacy(id) {
        setPriorityPage(0);
        setActivePharmacy(id);
        if (movements) {
            if (id && movementItem && String(movementItem.pharmacyId) !== id) onNavigate?.('stock-history');
            if (rows.current) rows.current.scrollTop = 0;
            return;
        }
        if (inventory && id && id !== stockFilters.pharmacy) setStockFilters(previous => ({ ...previous, pharmacy: '' }));
        if (archive && id && id !== filters.pharmacy) setFilters(previous => ({ ...previous, pharmacy: '' }));
        select(null);
        updateList({ page: 1 });
    }

    function select(id) {
        if (!selected && id) rowAnchor.current = {
            top: window.scrollY, row: rows.current?.scrollTop || 0, agenda: agenda.current?.scrollTop || 0,
            trigger: document.activeElement?.closest('.owner-agenda button'),
        };
        setSelected(id);
        setApiActionError('');
        setSelectedDocuments(null);
        if (id !== selected) setExpanded(false);
        setFeedback(null);
        if (id) {
            detailPanel.current?.scrollTo({ top: 0 });
            if (screen !== 'today' && window.matchMedia('(max-width: 1024px)').matches && rowAnchor.current) {
                requestAnimationFrame(() => {
                    if (detailPanel.current) window.scrollTo(0, Math.max(0, detailPanel.current.getBoundingClientRect().top + window.scrollY - 51));
                });
            }
        } else if (selected && rowAnchor.current) {
            const saved = rowAnchor.current;
            requestAnimationFrame(() => {
                if (rows.current) rows.current.scrollTop = saved.row;
                window.scrollTo(0, saved.top);
                agenda.current?.scrollTo({ top: saved.agenda });
                const trigger = saved.trigger?.isConnected ? saved.trigger : rows.current?.querySelector('[data-record="' + selected + '"]');
                trigger?.focus({ preventScroll: true });
            });
            rowAnchor.current = null;
        }
    }

    function retryRecords() {
        if (sites.error) reloadSites(value => value + 1);
        else refresh(value => value + 1);
    }

    function reloadSelectedDetails() {
        setSelectedDocuments(null);
        setFeedback(null);
        refreshDetail(value => value + 1);
    }

    function switchTab(next) {
        setPeriod('today');
        if (next === tab) {
            if (detailOpen) select(null);
            return;
        }
        setTab(next);
        setIssuesOnly(false);
        select(null);
        if (rows.current) rows.current.scrollTop = 0;
    }

    function openPriority(item) {
        setTab(item.state);
        setIssuesOnly(false);
        select(item.id);
    }

    function updateReservation(changes) {
        if (live) {
            if (changes.documents) {
                setSelectedDocuments(changes.documents);
                setFeedback('reviewed');
            }
            return;
        }
        const update = previous => previous.map(item => {
            if (item.id !== selected) return item;
            const history = item.history && changes.state && item.state !== changes.state
                ? [...item.history, { state: changes.state, at: Date.now() }] : item.history;
            return { ...item, ...changes, history };
        });
        if (archive) {
            setArchiveData(update);
            setReservations(update);
        } else {
            setReservations(update);
            setArchiveData(update);
        }
    }

    async function decide(next, reason, pickupInput) {
        if (live) {
            if (decisionPending.current) return false;
            decisionPending.current = true;
            setApiActionError('');
            try {
                await decideReservation(selected, next, reason, pickupInput);
                setFeedback(next);
                refresh(value => value + 1);
                return true;
            } catch (error) {
                if (next === 'completed' && (error.message === 'The pickup code is incorrect.' || error.message === 'The pickup code attempt limit has been reached.')) {
                    reloadSelectedDetails();
                }
                const messages = {
                    'The pickup code is incorrect.': 'رمز الاستلام غير صحيح.',
                    'The pickup code attempt limit has been reached.': 'بلغت الحد الأقصى لمحاولات إدخال رمز الاستلام.',
                    'The customer must request their pickup code first.': 'يجب أن يطلب العميل رمز الاستلام أولًا.',
                };
                const fallback = t('تعذّر تنفيذ الإجراء. تحقّق من حالة الحجز وحاول مرة أخرى.', 'Could not complete the action. Check the reservation status and try again.');
                setApiActionError(language === 'ar' ? messages[error.message] || fallback : error.message || fallback);
                return false;
            } finally {
                decisionPending.current = false;
            }
        }
        const pickup = { ar: '٢:٣٠ ظهرًا', en: '2:30 PM' };
        updateReservation(next === 'confirmed' ? { state: next, pickup, pickupMinutes: 870 } : { state: next, reason });
        setFeedback(next);
    }

    function openDashboardToday(tab, id, region) {
        const name = governorates[region]?.en;
        const key = ({ 'Al Balqa': 'Balqa', 'Ma’an': 'Maan', "Ma'an": 'Maan', 'Tafilah': 'Tafileh' })[name] || name;
        dashboardTarget.current = { tab, id, region: live ? key : region };
        onNavigate?.('today');
    }

    function shortcut(action) {
        if (action === 'addStock' && !inventory) {
            pendingAdd.current = true;
            onNavigate('inventory');
            return;
        }
        if (accountProfile) {
            setProfileShortcut({ action });
            return;
        }
        if (myPharmacies) {
            setPharmacyShortcut({ action });
            return;
        }
        if (dashboard) {
            if (action === 'pendingToday') openDashboardToday('pending');
            else setDashboardShortcut({ action });
            return;
        }
        if (inventory && action === 'addStock') openStockEditor('create');
        if (inventory && action === 'lowStock') changeStockFilters({ status: stockFilters.status === 'low' ? '' : 'low' });
        if (archive && action === 'date') {
            if (current && (expanded || window.matchMedia('(max-width: 1024px)').matches)) select(null);
            setDateRequest(value => value + 1);
        }
        if (archive && action === 'clearFilters') changeFilters(blankFilters);
        if (action === 'pickups') switchTab('confirmed');
        if (action === 'pending') switchTab('pending');
        if (action === 'todayStock') {
            switchTab('pending');
            setIssuesOnly(true);
            setList(previous => ({ ...previous, pending: { ...previous.pending, page: 1 } }));
        }
    }

    const searchLabel = movements ? t('ابحث عن دواء أو صيدلية أو رقم دفعة', 'Search medicine, pharmacy, or batch') :
        inventory ? t('ابحث باسم الدواء أو المادة الفعالة', 'Search medicines or active ingredients') : t('ابحث عن حجز', 'Search reservations');

    function changeQuery(query) {
        if (movements) {
            setMovementQuery(query);
            return;
        }
        updateList({ query, page: 1 });
        const matches = inventory ? stockQuery : matchesReservationQuery;
        if (current && !matches(current, normalize(query))) select(null);
    }

    const listFeedback = apiError ? <div className="owner-today-empty">
        <Toast error>{t('تعذّر تحميل البيانات.', 'Could not load the data.')}</Toast>
        <button type="button" onClick={retryRecords}>{t('إعادة المحاولة', 'Try again')}</button>
    </div> : busy ? <Skeleton variant="table" label={t('جارٍ التحميل…', 'Loading…')} /> : null;

    return (
        <OwnerLayout language={language} theme={theme} activePage={screen} pharmacies={pharmacyOptions} activePharmacyId={activePharmacy}
            accountAvatar={account?.user?.avatar_url}
            onPharmacyChange={changePharmacy} mobileOpen={mobileOpen} onMobileOpenChange={setMobileOpen}
            footer={live || myPharmacies || accountProfile ? null : <footer className="owner-today-demo">
                <span>{t('بيانات للمعاينة', 'Sample data')}</span>
                <div>
                    {!live && !inventory && current && ['pending', 'confirmed'].includes(current.state) &&
                        <button type="button" onClick={() => decide(current.state === 'pending' ? 'expired' : 'pickupExpired')}>
                            {t('محاكاة انتهاء المهلة', 'Simulate deadline expiry')}
                        </button>}
                    {!live && <button type="button" onClick={() => {
                        setReservations(initialReservations);
                        setArchiveData(archiveReservations);
                        if (inventory || movements) {
                            setMovementQuery('');
                            setStock(defaultStock);
                            setStockFilters(blankStockFilters);
                            try { window.localStorage.removeItem(stockStorage); } catch { /* Storage is optional for reset. */ }
                        }
                        setFilters(blankFilters);
                        setList({ confirmed: blankList, pending: blankList, archive: blankList, inventory: blankList });
                        setActivePharmacy('');
                        setIssuesOnly(false);
                        setTab('confirmed');
                        select(null);
                    }}>{t('إعادة المعاينة', 'Reset preview')}</button>}
                </div>
            </footer>}
            onNavigate={onNavigate} onShortcut={shortcut}
            shortcutState={{ lowStock: { pressed: stockFilters.status === 'low' }, clearFilters: { visible: hasFilters }, pending: { pressed: !weekly && tab === 'pending' }, pickups: { pressed: !weekly && tab === 'confirmed' },
                todayStock: { pressed: !weekly && issuesOnly && tab === 'pending' } }}
            searchEndpoint={live ? '/pharmacy-operations/quick-search' : undefined}
            searchItems={(!live && (inventory || movements) ? scopedStock : []).map(item => {
                const medicine = medicineFor(item);
                return { id: item.id, label: medicine.name, keywords: Object.values(medicine.ingredient).join(' ') + ' ' + pharmacyName(item.pharmacyId) };
            })}
            onSearchSelect={hit => {
                if (hit.section === 'pharmacies') {
                    onNavigate?.('my-pharmacies', { pharmacyId: hit.id });
                    return;
                }
                if (hit.section === 'reservations') {
                    onNavigate?.('reservations', { reservationId: hit.id });
                    select(hit.id);
                    return;
                }
                if (hit.section === 'inventory') {
                    onNavigate?.('inventory', { medicineId: hit.id });
                    select(hit.id);
                    return;
                }
                const item = scopedStock.find(record => record.id === hit.id);
                if (!item) return;
                if (movements) {
                    onNavigate?.('stock-history', { medicineId: item.id });
                    return;
                }
                changeStockFilters(blankStockFilters);
                updateList({ query: '#' + item.id, page: 1 });
                select(item.id);
            }}>
            {live && pharmacyOptions.length > 0 && <IncomingReservations key={activePharmacy || 'all'} activePharmacy={activePharmacy}
                language={language} records={screen === 'today' && !priorityList ? records.data : null} useList={screen === 'today' && !priorityList} />}
            {accountProfile ? <Suspense fallback={<Skeleton variant="detail" />}><OwnerProfile
                language={language} theme={theme} shortcut={profileShortcut} session={account ?? (live ? null : { error: true })}
                onReload={() => { setAccount(null); setAccountRevision(value => value + 1); }} onProfileSaved={user => setAccount({ user })}
                onLanguage={() => setLanguage(t('en', 'ar'))} onTheme={switchTheme} /></Suspense> :
            myPharmacies ? <OwnerPharmaciesLoadBoundary language={language}>
                <Suspense fallback={<Skeleton variant="table" label={t('جارٍ تحميل الصيدليات…', 'Loading pharmacies…')} />}><OwnerPharmacies
                language={language} theme={theme} pharmacyId={pharmacyId} shortcut={pharmacyShortcut}
                onOpen={id => onNavigate?.('my-pharmacies', { pharmacyId:id })} onRegistered={() => reloadSites(value => value + 1)}
                onLanguage={() => setLanguage(t('en', 'ar'))} onTheme={switchTheme} /></Suspense>
            </OwnerPharmaciesLoadBoundary> :
            dashboard ? <Suspense fallback={<Skeleton variant="chart" />}><OwnerDashboard
                language={language} theme={theme} live={live} pharmacies={pharmacyOptions} activePharmacy={activePharmacy}
                sitesLoading={sites.loading} sitesError={sites.error} revision={revision} onPharmacyChange={changePharmacy}
                onRetrySites={() => reloadSites(value => value + 1)} onOpenPharmacies={() => onNavigate?.('my-pharmacies')}
                onLanguage={() => setLanguage(t('en', 'ar'))} onTheme={switchTheme}
                onToday={openDashboardToday} shortcut={dashboardShortcut} records={archiveData} /></Suspense> :
            <div className="owner-today" data-screen={screen} data-record-layout={layout}
                data-show-detail={detailOpen} data-period={screen === 'today' ? period : undefined}
                aria-busy={busy || undefined} onClickCapture={showGlassFeedback}>
                <label className="owner-today-mobile-scope">
                    <span>{t('الصيدلية النشطة', 'Active pharmacy')}</span>
                    <select value={activePharmacy} onChange={event => changePharmacy(event.target.value)}>
                        <option value="">{t('كل صيدلياتي', 'All my pharmacies')}</option>
                        {pharmacyOptions.map(pharmacy => <option key={pharmacy.id} value={pharmacy.id}>
                            {typeof pharmacy.name === 'string' ? pharmacy.name : pharmacy.name[language]}
                        </option>)}
                    </select>
                </label>
                {detailOpen && !movements && <div className="owner-today-mobile-detail-controls owner-today-controls">
                    <button type="button" aria-label={t('الوضع الداكن', 'Dark mode')} aria-pressed={theme === 'dark'}
                        onClick={switchTheme}>{theme === 'dark' ? '☀' : '☾'}</button>
                    <button type="button" onClick={() => setLanguage(t('en', 'ar'))} lang={t('en', 'ar')}>{t('English', 'العربية')}</button>
                </div>}
                <section className="owner-today-list" inert={detailOpen && expanded || undefined} aria-labelledby="owner-today-heading">
                    <header className="owner-today-list-header">
                        <div className="owner-today-between"><h1 id="owner-today-heading" title={pageTitle}>
                            {screen === 'today' ? <SchedulePeriod language={language} value={period}
                                onChange={value => { select(null); setPeriod(value); }} /> : pageTitle}
                        </h1>
                            <div className="owner-today-controls">
                                <button type="button" aria-label={t('الوضع الداكن', 'Dark mode')} aria-pressed={theme === 'dark'}
                                    onClick={switchTheme}>{theme === 'dark' ? '☀' : '☾'}</button>
                                <button type="button" onClick={() => setLanguage(t('en', 'ar'))} lang={t('en', 'ar')}>{t('English', 'العربية')}</button>
                            </div>
                        </div>
                        {screen === 'today' && !weekly && <div className="owner-today-tabs" role="group" aria-label={t('عروض اليوم', 'Today views')}>
                            {['confirmed', 'pending'].map(value => (
                                <button type="button" key={value} dir="auto" aria-pressed={value === tab} onClick={() => switchTab(value)}>
                                    {value === 'pending' ? t('تتطلب ردًا', 'Needs response') : t('استلامات اليوم', 'Today’s pickups')}
                                    <span>{digits(scoped.filter(item => item.state === value && matchesTodayRegion(item)).length)}</span>
                                </button>
                            ))}
                        </div>}
                        {!weekly && <div className="owner-today-search-row">
                            <div className="smart-medicine-query"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg>
                                <ManagementSearchInput language={language} value={movements ? movementQuery : state.query} placeholder={searchLabel}
                                    aria-label={recordView ? searchLabel : t('ابحث برقم الحجز أو الدواء', 'Search by reservation number or medicine')} onChange={event => changeQuery(event.target.value)} />
                                <SmartMedicineButton language={language} value={movements ? movementQuery : state.query} onResult={changeQuery} />
                            </div>
                            {inventory && <>
                                <button type="button" className="owner-today-primary owner-stock-add" onClick={() => openStockEditor('create')}
                                    aria-label={t('إضافة دواء للمخزون', 'Add medicine to inventory')} title={t('إضافة دواء للمخزون', 'Add medicine to inventory')}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h14m-7-7v14" /></svg>
                                </button>
                                {(stockFilters.pharmacy || stockFilters.status) && <button type="button" className="stock-clear-inline" onClick={() => changeStockFilters(blankStockFilters)}>{t('إزالة عوامل التصفية', 'Clear filters')}</button>}
                                <ManagementFilters owner language={language} className="owner-reservation-filters owner-stock-filters"
                                    count={[stockFilters.pharmacy, stockFilters.status].filter(Boolean).length} onClear={() => changeStockFilters(blankStockFilters)}>
                                    <label><span>{t('الصيدلية', 'Pharmacy')}</span><select value={stockFilters.pharmacy} onChange={event => changeStockFilters({ pharmacy: event.target.value })}>
                                        <option value="">{t('كل الصيدليات', 'All pharmacies')}</option>
                                        {pharmacyOptions.filter(pharmacy => !activePharmacy || String(pharmacy.id) === activePharmacy)
                                            .map(pharmacy => <option key={pharmacy.id} value={pharmacy.id}>{pharmacy.name[language]}</option>)}
                                    </select></label>
                                    <label><span>{t('حالة المخزون', 'Stock status')}</span><select value={stockFilters.status} onChange={event => changeStockFilters({ status: event.target.value })}>
                                        <option value="">{t('كل الحالات', 'All statuses')}</option>
                                        {Object.entries(inventoryStatuses).map(([id, label]) => <option key={id} value={id}>{label[language]}</option>)}
                                    </select></label>
                                </ManagementFilters>
                            </>}
                            {archive && <>
                                <Suspense fallback={null}><ReservationDateFilter language={language} from={filters.from} to={filters.to} onChange={changeFilters} openRequest={dateRequest} /></Suspense>
                                {hasFilters && <button type="button" className="owner-reservation-clear" onClick={() => changeFilters(blankFilters)}>{t('إزالة عوامل التصفية', 'Clear filters')}</button>}
                            </>}
                            {!recordView && tab === 'pending' && <button type="button" aria-pressed={issuesOnly} onClick={() => {
                                setIssuesOnly(!issuesOnly); updateList({ page: 1 });
                                if (!issuesOnly && current && !stockIssue(current)) select(null);
                            }}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 5h20" /><path d="M6 12h12" /><path d="M9 19h6" /></svg><span>{t('مشاكل المخزون', 'Stock issues')}</span></button>}
                            {archive && <ManagementFilters owner language={language} className="owner-reservation-filters"
                                count={[filters.pharmacy, filters.region, filters.payment, filters.status].filter(Boolean).length} onClear={() => changeFilters({ pharmacy: '', region: '', payment: '', status: '' })}>
                                <label><span>{t('الصيدلية', 'Pharmacy')}</span><select value={filters.pharmacy} onChange={event => changeFilters({ pharmacy: event.target.value })}>
                                    <option value="">{t('كل الصيدليات', 'All pharmacies')}</option>
                                    {pharmacyOptions.filter(pharmacy => (!filters.region || pharmacy.region === filters.region) &&
                                        (!activePharmacy || String(pharmacy.id) === activePharmacy)).map(pharmacy =>
                                        <option key={pharmacy.id} value={pharmacy.id}>{pharmacy.name[language]}</option>)}
                                </select></label>
                                <label><span>{t('المحافظة', 'Governorate')}</span><select value={filters.region} onChange={event => changeFilters({ region: event.target.value })}>
                                    <option value="">{t('كل المحافظات', 'All governorates')}</option>
                                    {Object.entries(regionOptions).map(([id, name]) => <option key={id} value={id}>{name[language]}</option>)}
                                </select></label>
                                <label><span>{t('الدفع', 'Payment')}</span><PaymentFilter language={language} value={filters.payment} onChange={changeFilters} /></label>
                                <label><span>{t('الحالة', 'Status')}</span><select value={filters.status} onChange={event => changeFilters({ status: event.target.value })}>
                                    <option value="">{t('كل الحالات', 'All statuses')}</option>
                                    {Object.entries(reservationStatuses).filter(([id]) => id !== 'pickupExpired').map(([id, name]) =>
                                        <option key={id} value={id}>{name[language]}</option>)}
                                </select></label>
                            </ManagementFilters>}
                            {movementItem && <div className="owner-movement-scope">
                                <button type="button" onClick={() => onNavigate?.('inventory', { medicineId: movementItem.id, expanded: restoreExpanded })}>
                                    {t('العودة للدواء', 'Back to medicine')}
                                </button>
                                <strong>{medicineFor(movementItem).name[language]} · {pharmacyName(movementItem.pharmacyId)}</strong>
                                <button type="button" onClick={() => onNavigate?.('stock-history')}>{t('عرض كل الحركات', 'Show all movements')}</button>
                            </div>}
                        </div>}
                    </header>
                    {weekly ? <div ref={agenda} className="owner-agenda">
                        {apiError ? listFeedback : <OwnerAgenda key={[activePharmacy, todayRegion].join(':')} {...{ language, live, activePharmacy, revision }}
                            priorityList={priorityList ? { page: priorityPage, change: setPriorityPage, total: records.total, pages: records.pages } : null}
                            region={todayRegion} enabled={pharmacyOptions.length > 0}
                            items={scoped.filter(matchesTodayRegion)} scope={activePharmacy ? pharmacyName(activePharmacy) : t('كل صيدلياتي', 'All my pharmacies')}
                            pharmacyName={activePharmacy ? undefined : pharmacyName} loading={busy}
                            onOpen={openPriority} onEvent={select} />}
                    </div> : movements ? <Suspense fallback={listFeedback ?? <Skeleton variant="detail" label={t('جارٍ التحميل…', 'Loading…')} />}><OwnerStockMovements language={language} items={scopedStock} scopedItem={movementItem} empty={listFeedback}
                        query={movementQuery} pharmacyName={pharmacyName} rowsRef={rows} onClearQuery={() => setMovementQuery('')}
                        onShowAll={() => onNavigate?.('stock-history')}
                        onOpenInventory={() => onNavigate?.(pharmacyOptions.length ? 'inventory' : 'my-pharmacies')} hasPharmacies={pharmacyOptions.length > 0} /></Suspense> : <OwnerTable language={language} state={state} columns={columns} onChange={updateList} rowsRef={rows}
                        resultsLabel={inventory ? t('نتائج المخزون', 'Inventory results') : archive ? t('نتائج الحجوزات', 'Reservation results') : undefined}
                        empty={listFeedback ?? <div className="owner-today-empty">
                            {(state.query || (archive && hasFilters) || (inventory && (stockFilters.pharmacy || stockFilters.status)) || (!recordView && (issuesOnly || todayRegion))) ? <>
                            <p role="status">{t('لا توجد نتائج تطابق البحث أو عوامل التصفية.', 'No results match your search or filters.')}</p>
                            <button type="button" onClick={() => {
                                if (archive) changeFilters(blankFilters);
                                if (inventory) changeStockFilters(blankStockFilters);
                                setIssuesOnly(false);
                                setTodayRegion('');
                                changeQuery('');
                            }}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button></>
                            : live && !pharmacyOptions.length ? <>
                                <p role="status">{t('لا توجد صيدليات مرتبطة بحسابك بعد.', 'There are no pharmacies linked to your account yet.')}</p>
                                <button type="button" onClick={() => onNavigate?.('my-pharmacies')}>{t('فتح صيدلياتي', 'Open My pharmacies')}</button>
                            </> : inventory ? <>
                                <p role="status">{t('لا توجد أدوية في المخزون بعد.', 'There are no medicines in stock yet.')}</p>
                                <button type="button" onClick={() => openStockEditor('create')}>{t('إضافة دواء للمخزون', 'Add medicine to inventory')}</button>
                            </> : <p role="status">{archive ? t('لا توجد حجوزات حتى الآن.', 'There are no reservations yet.')
                                : tab === 'pending' ? t('لا توجد حجوزات تحتاج إلى رد. يمكنك مراجعة استلامات اليوم.', 'No reservations need a response. You can check today’s pickups.')
                                    : t('لا توجد استلامات مجدولة اليوم. يمكنك مراجعة الحجوزات التي تحتاج إلى رد.', 'No pickups are scheduled today. You can check reservations that need a response.')}</p>}
                            {!recordView && !state.query && !issuesOnly && !todayRegion && (!live || pharmacyOptions.length > 0) &&
                                <button type="button" onClick={() => switchTab(tab === 'pending' ? 'confirmed' : 'pending')}>
                                    {tab === 'pending' ? t('عرض استلامات اليوم', 'View today’s pickups') : t('عرض الحجوزات التي تحتاج إلى رد', 'View reservations that need a response')}
                                </button>}
                        </div>}
                        busy={busy} pagination={paged ? { pages: records.pages ?? state.page } : undefined} items={sorted} renderRow={item => inventory
                            ? <InventoryRow key={item.id} item={item} photo={live ? item.photo : stock.photos[item.medicineId]}
                                {...{ selected, language, digits, t, pharmacyName, select, openStockEditor }} />
                            : <OwnerReservationRow key={item.id} item={item} code={sortKeys.reservation(item)}
                                paymentStatus={sortKeys.payment(item)} {...{ selected, language, digits, archive, tab, regionName, select }} />
                        } />}
                </section>
                <section className="owner-today-detail" hidden={movements} ref={detailPanel} inert={!detailOpen || undefined} aria-label={inventory ? t('تفاصيل الدواء', 'Medicine details') : t('تفاصيل الحجز', 'Reservation details')}>
                    <Suspense fallback={<Skeleton variant="detail" label={t('جارٍ التحميل…', 'Loading…')} />}>
                    {live && selected && selection.error ? <div className="owner-today-empty">
                        <Toast error>{t('تعذّر تحميل التفاصيل.', 'Could not load details.')}</Toast>
                        <button type="button" onClick={reloadSelectedDetails}>{t('إعادة المحاولة', 'Try again')}</button>
                        <button type="button" onClick={() => select(null)}>{t('العودة إلى القائمة', 'Back to list')}</button>
                    </div> : live && selected && selection.loading ? <Skeleton variant="detail" label={t('جارٍ التحميل…', 'Loading…')} />
                    : !current ? null : inventory ? <OwnerInventoryDetails live={live} item={current} pharmacy={current && pharmacyName(current.pharmacyId)}
                        photo={current && (live ? current.photo : stock.photos[current.medicineId])} language={language} expanded={expanded}
                        onExpand={() => setExpanded(value => !value)} onClose={() => select(null)} onEdit={openStockEditor} onHistory={openStockHistory} />
                        : <TodayReservationDetails live={live} actionError={apiActionError} clearActionError={() => setApiActionError('')} item={current} language={language} onClose={() => select(null)}
                        expanded={expanded} onExpand={() => setExpanded(value => !value)}
                        region={archive && current ? regionName(current.region) : undefined}
                        pharmacy={archive || current?.history?.length ? pharmacyName(current.pharmacyId) : undefined}
                        onUpdate={updateReservation} onDecision={decide} result={feedback} onRefreshDocuments={live ? reloadSelectedDetails : undefined}
                        canAdvance={!weekly && Boolean(selectedRow && visible.find(item => item.id !== selected))}
                        onNext={() => select(visible.find(item => item.id !== selected)?.id || null)} />}
                    </Suspense>
                </section>
                <TodayScrollShadows key={weekly ? 'week' : 'table'} />
                {inventory && stockNotice && <Toast onDismiss={() => setStockNotice('')}>{stockNotice}</Toast>}
                {inventory && stockEdit && <Suspense fallback={null}><InventoryEditor live={live} pharmacies={pharmacyOptions} edit={stockEdit} items={live ? scopedStock : stock.items} photos={stock.photos} activePharmacy={activePharmacy}
                    language={language} onSave={saveStock} onClose={() => setStockEdit(null)} /></Suspense>}
            </div>}
        </OwnerLayout>
    );
}
