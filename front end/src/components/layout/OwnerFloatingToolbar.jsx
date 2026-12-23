import Skeleton from '../Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import toolbarStyles from '../../styles/OwnerFloatingToolbar.css?raw';
import ManagementDock from './ManagementDock';
import useMobileLayout from '../../customer/useMobileLayout';
import SmartMedicineButton from '../../customer/SmartMedicineButton.jsx';
import { request } from '../../services/laravel.js';
import { useEffect, useId, useRef, useState } from 'react';

const actionsByPage = {
    dashboard: ['editCards', 'mapScope', 'pendingToday'],
    'admin-dashboard': ['editCards', 'showCards'],
    'admin-pharmacies': ['addPharmacy', 'date'],
    'admin-medicines': ['addMedicine'],
    'admin-insurance': ['addInsurer'],
    'admin-customers': ['addCustomer'],
    'admin-reservations': ['date'],
    'admin-audit': ['date'],
    'admin-profile': ['profile', 'password'],
    today: ['pending', 'pickups', 'todayStock'],
    reservations: ['date', 'clearFilters'],
    inventory: ['addStock', 'lowStock'],
    'stock-history': ['openInventory'],
    'my-pharmacies': ['addPharmacy'],
    'managed-pharmacy': ['editPharmacy', 'myPharmacies'],
    'owner-profile': ['profile', 'password'],
};

const actions = {
    editCards: ['تعديل البطاقات', 'Edit cards', 'edit'],
    showCards: ['إظهار بطاقة', 'Show card', 'add'],
    mapScope: ['الخريطة', 'Map', 'map'],
    pendingToday: ['حجوزات تتطلب ردًا', 'Reservations needing response', 'clock'],
    pending: ['تتطلب ردًا', 'Needs response', 'clock'],
    pickups: ['استلامات اليوم', 'Today’s pickups', 'bag'],
    todayStock: ['مشاكل المخزون', 'Stock issues', 'filter'],
    date: ['تصفية حسب التاريخ', 'Date filter', 'calendar'],
    clearFilters: ['إزالة عوامل التصفية', 'Clear filters', 'filter'],
    addMedicine: ['إضافة دواء', 'Add medicine', 'add'],
    addInsurer: ['إضافة شركة تأمين', 'Add insurance company', 'add'],
    addCustomer: ['إضافة عميل', 'Add customer', 'add'],
    addStock: ['إضافة دواء', 'Add medicine', 'add'],
    lowStock: ['مخزون منخفض', 'Low stock', 'filter'],
    openInventory: ['المخزون', 'Inventory', 'shop', 'inventory'],
    addPharmacy: ['إضافة صيدلية', 'Add pharmacy', 'add'],
    editPharmacy: ['تعديل الصيدلية', 'Edit pharmacy', 'edit'],
    myPharmacies: ['صيدلياتي', 'My pharmacies', 'store', 'my-pharmacies'],
    profile: ['تعديل الملف', 'Edit profile', 'edit'],
    password: ['تغيير كلمة السر', 'Change password', 'lock'],
};

const icons = {
    back: 'M20 12H4m7-7-7 7 7 7',
    forward: 'M4 12h16m-7-7 7 7-7 7',
    shop: 'M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0v-2m0 4v6h14v-6',
    search: 'm21 21-4-4m2-6a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    menu: 'M4 6h16M4 12h16M4 18h16',
    edit: 'M4 20l4-1 11-11-3-3L5 16l-1 4Zm10-13 3 3',
    map: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-6 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    calendar: 'M4 6h16v14H4zM8 3v5m8-5v5M4 10h16',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
    bag: 'M5 8h14l1 12H4L5 8Zm4 0V6a3 3 0 0 1 6 0v2',
    filter: 'M4 7h16M7 12h10m-7 5h4',
    add: 'M5 12h14m-7-7v14',
    store: 'M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0H3v-2m2 4v6h14v-6',
    package: 'M12 22 3 17V7l9-5 9 5v10l-9 5Zm0 0V12m9-5-9 5-9-5m4.5-2.5 9 5',
    lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4m-4 4v2',
};

const copy = {
    ar: {
        search: 'بحث سريع', sections: 'الأقسام', shortcuts: 'اختصارات الصفحة', choose: 'اختيار الاختصارات',
        move: 'اسحب لتحريك الشريط أو استخدم مفاتيح الأسهم', reset: 'إرجاع مكان الشريط',
        prompt: 'ابحث عن دواء أو صيدلية أو حجز', empty: 'لا توجد نتائج مطابقة', close: 'إغلاق',
        loading: 'جارٍ البحث…', failed: 'تعذّر تحميل النتائج. أعد المحاولة.',
    },
    en: {
        search: 'Quick search', sections: 'Sections', shortcuts: 'Page shortcuts', choose: 'Choose shortcuts',
        move: 'Drag the toolbar or use the arrow keys to move it', reset: 'Reset toolbar position',
        prompt: 'Search medicines, pharmacies, or reservations', empty: 'No matching results', close: 'Close',
        loading: 'Searching…', failed: 'Could not load results. Try again.',
    },
};

const recordGroups = {
    medicines: ['الأدوية', 'Medicines'], inventory: ['المخزون', 'Inventory'],
    pharmacies: ['الصيدليات', 'Pharmacies'], reservations: ['الحجوزات', 'Reservations'],
    customers: ['العملاء', 'Customers'], requests: ['طلبات المراجعة', 'Review requests'],
    insurance: ['شركات التأمين', 'Insurance companies'], audit: ['سجل النشاط', 'Activity log'],
};

function readPreferences(storageKey) {
    try {
        const saved = JSON.parse(window.localStorage.getItem(storageKey));
        return {
            positions: saved?.positions || {}, shortcuts: saved?.shortcuts || {},
            phoneFolded: saved?.phoneFolded, desktopFolded: saved?.desktopFolded,
        };
    } catch {
        return { positions: {}, shortcuts: {} };
    }
}

const icon = (name, strokeWidth = 1.8) => (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>
);

function HistoryButtons({ locale }) {
    const navigation = window.navigation;
    const current = () => [navigation?.canGoBack ?? history.length > 1, navigation?.canGoForward ?? true];
    const [[back, forward], setAvailable] = useState(current);
    useEffect(() => {
        const refresh = () => setAvailable(current());
        navigation?.addEventListener('currententrychange', refresh);
        window.addEventListener('pageshow', refresh);
        return () => {
            navigation?.removeEventListener('currententrychange', refresh);
            window.removeEventListener('pageshow', refresh);
        };
    }, [navigation]);

    const rtl = locale === 'ar';
    const previous = rtl ? 'رجوع' : 'Back';
    const next = rtl ? 'تقدّم' : 'Forward';
    return <>
        <button type="button" className="owner-toolbar-back" title={previous} aria-label={previous}
            disabled={!back} onClick={() => history.back()}>{icon(rtl ? 'forward' : 'back')}</button>
        <button type="button" className="owner-toolbar-forward" title={next} aria-label={next}
            disabled={!forward} onClick={() => history.forward()}>{icon(rtl ? 'back' : 'forward')}</button>
    </>;
}

export default function OwnerFloatingToolbar({
    language = 'ar', activePage = 'reservations', mobileOpen = false, onToggleMobile, onNavigate,
    onSignOut, onShortcut, shortcutState = {}, searchItems = [], searchEndpoint, onSearchSelect, sidebarId, toolbarVariant,
}) {
    const locale = language === 'en' ? 'en' : 'ar';
    const ui = copy[locale];
    const mobile = useMobileLayout();
    const admin = toolbarVariant === 'admin';
    const prompt = ui.prompt;
    const storageKey = admin ? 'mawjood.admin.toolbar.v1' : 'mawjood.owner.toolbar.v1';
    const pickerId = useId();
    const layer = useRef(null), bar = useRef(null), grip = useRef(null);
    const picker = useRef(null), pickerButton = useRef(null), dialog = useRef(null), searchInput = useRef(null);
    const drag = useRef(null);
    const [preferences, setPreferences] = useState(() => readPreferences(storageKey));
    const [size, setSize] = useState({ width: 0, height: 0, compact: false, phone: false });
    const [dragging, setDragging] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [remote, setRemote] = useState(null);
    const [revision, setRevision] = useState(0);
    const term = query.trim();
    const currentResults = term && remote?.term === term && remote?.revision === revision ? remote : null;
    const busy = Boolean(searchEndpoint && term && !currentResults);
    useEffect(() => {
        if (!searchEndpoint || !term) return;
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                const { data } = await request(searchEndpoint, { query: { q: term }, signal: controller.signal });
                if (!controller.signal.aborted) setRemote({ term, revision, data });
            } catch {
                if (!controller.signal.aborted) setRemote({ term, revision, error: true });
            }
        }, 220);
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [searchEndpoint, term, revision]);
    const compact = size.compact;
    const foldKey = size.phone ? 'phoneFolded' : 'desktopFolded';
    const folded = typeof preferences[foldKey] === 'boolean' ? preferences[foldKey] : size.phone;
    const foldLabel = locale === 'ar' ? (folded ? 'توسيع الاختصارات' : 'طيّ الاختصارات')
        : (folded ? 'Expand shortcuts' : 'Collapse shortcuts');
    const mode = compact ? 'compact' : 'wide';
    const position = preferences.positions[mode];
    const moved = Array.isArray(position) && position.length === 2 &&
        position.every(value => Number.isFinite(value) && value >= 0 && value <= 1);
    const availableActions = actionsByPage[activePage] || [];
    const chosen = preferences.shortcuts[activePage];
    const shortcutIds = availableActions.filter(id => shortcutState[id]?.visible !== false);
    const shown = shortcutIds.filter(id => (Array.isArray(chosen) ? chosen : shortcutIds.slice(0, 2)).includes(id));
    const label = id => shortcutState[id]?.label?.[locale] || actions[id][locale === 'ar' ? 0 : 1];
    const margin = 8;
    const travelX = Math.max(0, size.width - margin * 2);
    const travelY = Math.max(0, size.height - margin * 2);

    useEffect(() => {
        if (mobile) return;
        function measure() {
            if (!layer.current || !bar.current) return;
            const bounds = layer.current.getBoundingClientRect();
            const width = Math.min(bounds.right, window.innerWidth) - Math.max(0, bounds.left) - bar.current.offsetWidth;
            const height = Math.min(bounds.bottom, window.innerHeight) - Math.max(0, bounds.top) - bar.current.offsetHeight;
            const compact = bounds.width <= 1024;
            const phone = bounds.width <= 640;
            setSize(previous => previous.width === width && previous.height === height && previous.compact === compact && previous.phone === phone
                ? previous : { width, height, compact, phone });
        }
        const observer = new ResizeObserver(measure);
        observer.observe(layer.current);
        observer.observe(bar.current);
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', measure, { passive: true });
        measure();
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
            window.removeEventListener('scroll', measure);
        };
    }, [mobile]);

    useEffect(() => {
        try { window.localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* browser storage is optional */ }
    }, [preferences, storageKey]);

    useEffect(() => {
        picker.current?.hidePopover();
    }, [activePage, folded]);

    function openSearch() {
        if (dialog.current.open || (!mobile && !bar.current?.getClientRects().length)) return;
        picker.current.hidePopover();
        setQuery('');
        dialog.current.showModal();
        searchInput.current.focus();
    }

    useEffect(() => {
        function shortcut(event) {
            if (event.repeat || event.defaultPrevented || event.altKey || event.shiftKey || event.isComposing ||
                event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"]') ||
                !(event.ctrlKey || event.metaKey) || (event.code !== 'KeyK' && event.key.toLowerCase() !== 'k') ||
                document.querySelector('dialog[open]')) return;
            event.preventDefault();
            openSearch();
        }
        window.addEventListener('keydown', shortcut);
        return () => window.removeEventListener('keydown', shortcut);
    }, [mobile]);

    function invoke(id) {
        if (shortcutState[id]?.disabled) return;
        const destination = actions[id][3];
        if (destination) onNavigate?.(destination);
        else onShortcut?.(id);
    }

    function updatePosition(x, y) {
        const fraction = (value, range) => range ? Math.min(1, Math.max(0, (value - margin) / range)) : 0;
        setPreferences(previous => ({
            ...previous,
            positions: { ...previous.positions, [mode]: [fraction(x, travelX), fraction(y, travelY)] },
        }));
    }

    function resetPosition() {
        setPreferences(previous => ({
            ...previous,
            positions: { ...previous.positions, [mode]: null },
        }));
        picker.current.hidePopover();
        grip.current.focus({ preventScroll: true });
    }

    function moveFromViewport(left, top) {
        const frame = layer.current.getBoundingClientRect();
        updatePosition(left - Math.max(0, frame.left), top - Math.max(0, frame.top));
    }

    function startDrag(event) {
        if (event.button !== 0 || drag.current) return;
        const bounds = bar.current.getBoundingClientRect();
        drag.current = { id: event.pointerId, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
        event.currentTarget.setPointerCapture(event.pointerId);
        picker.current.hidePopover();
    }

    function moveDrag(event) {
        if (drag.current?.id !== event.pointerId) return;
        setDragging(true);
        moveFromViewport(event.clientX - drag.current.x, event.clientY - drag.current.y);
    }

    function endDrag(event) {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = null;
        setDragging(false);
    }

    function moveWithKey(event) {
        const offsets = { ArrowLeft: [-18, 0], ArrowRight: [18, 0], ArrowUp: [0, -18], ArrowDown: [0, 18] };
        const offset = offsets[event.key];
        if (event.key === 'Home') resetPosition();
        else if (offset) {
            const bounds = bar.current.getBoundingClientRect();
            moveFromViewport(bounds.left + offset[0], bounds.top + offset[1]);
        } else return;
        event.preventDefault();
    }

    function togglePicker() {
        const menu = picker.current;
        if (menu.matches(':popover-open')) { menu.hidePopover(); return; }
        menu.showPopover();
        const button = pickerButton.current.getBoundingClientRect();
        const bounds = menu.getBoundingClientRect();
        menu.style.left = Math.max(6, Math.min(button.right - bounds.width, window.innerWidth - bounds.width - 6)) + 'px';
        menu.style.top = (button.top >= bounds.height + 8
            ? button.top - bounds.height - 8
            : Math.min(button.bottom + 8, window.innerHeight - bounds.height - 6)) + 'px';
    }

    const normalized = term.toLowerCase();
    const actionsForQuery = shortcutIds.filter(id => !shortcutState[id]?.disabled && label(id).toLowerCase().includes(normalized));
    const results = actionsForQuery.map(id => ({ id, name: label(id), run: () => invoke(id) }));
    if (term) {
        for (const item of searchItems) {
            const name = item.label?.[locale] || item.label?.en || item.label?.ar || '';
            if ((name + ' ' + (item.keywords || '')).toLowerCase().includes(normalized)) {
                results.push({ id: 'record-' + item.id, name, run: () => onSearchSelect?.(item) });
            }
        }
    }

    return (
        <div className="owner-toolbar-layer" ref={layer} data-moved={moved} data-mobile-open={mobileOpen} data-page={activePage}>
            <style>{toolbarStyles}</style>
            {mobile && <ManagementDock key={activePage} {...{ layer, admin, locale, activePage }}
                navigate={onNavigate} search={openSearch} add={() => onShortcut('addStock')} signOut={onSignOut}
                shortcuts={run => shortcutIds.filter(id => id !== 'addStock').map(id =>
                    <button key={id} type="button" disabled={shortcutState[id]?.disabled}
                        aria-pressed={shortcutState[id]?.pressed} onClick={() => run(() => invoke(id))}>
                        <span>{icon(actions[id][2])}</span>{label(id)}
                    </button>)} />}
            <div className="owner-toolbar" role="toolbar" aria-label={ui.shortcuts} ref={bar} data-dragging={dragging}
                data-folded={folded || undefined} style={moved ? { '--toolbar-x': margin + travelX * position[0] + 'px', '--toolbar-y': margin + travelY * position[1] + 'px' } : undefined}>
                <button type="button" className="owner-toolbar-grip" ref={grip} disabled={mobileOpen} aria-label={ui.move} title={ui.move}
                    onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
                    onPointerCancel={endDrag} onLostPointerCapture={endDrag} onKeyDown={moveWithKey}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                        <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" />
                        <circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" />
                        <circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
                    </svg>
                </button>
                <button type="button" className="owner-toolbar-mobile-menu" hidden={admin ? !sidebarId : !onToggleMobile}
                    aria-expanded={admin ? undefined : mobileOpen} aria-controls={sidebarId} popoverTarget={admin ? sidebarId : undefined}
                    aria-label={ui.sections} onClick={onToggleMobile}>{icon('menu')}</button>
                {!mobile && <HistoryButtons locale={locale} />}
                <button type="button" className="owner-toolbar-search" aria-keyshortcuts="Control+k Meta+k" aria-haspopup="dialog" aria-label={ui.search} title={ui.search} onClick={openSearch}>
                    {icon('search')}{!folded && <><span>{ui.search}</span><kbd dir="ltr">Ctrl + K</kbd></>}
                </button>
                {!folded && shown.length > 0 && <span className="owner-toolbar-divider" aria-hidden="true" />}
                {!folded && shown.length > 0 && <div className="owner-toolbar-actions">{shown.map(id => (
                    <button type="button" className="owner-toolbar-shortcut" key={id} aria-label={label(id)} title={label(id)}
                        aria-pressed={shortcutState[id]?.pressed} disabled={shortcutState[id]?.disabled} onClick={() => invoke(id)}>
                        {icon(actions[id][2], activePage === 'today' ? 2 : 1.8)}<span>{label(id)}</span>
                    </button>
                ))}</div>}
                <button type="button" className="owner-toolbar-fold" aria-expanded={!folded} aria-label={foldLabel} title={foldLabel}
                    onClick={() => setPreferences(previous => ({ ...previous, [foldKey]: !folded }))}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={folded ? 'M5 16h14M8 11l4-4 4 4' : 'M5 16h14M8 7l4 4 4-4'} />
                    </svg>
                </button>
                <button type="button" hidden={folded} className="owner-toolbar-options" ref={pickerButton} aria-label={ui.choose} aria-expanded={pickerOpen}
                    aria-controls={pickerId} onClick={togglePicker}>
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
                        <circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" />
                    </svg>
                </button>
            </div>
            <div className="owner-toolbar-picker" ref={picker} id={pickerId} popover="auto"
                onToggle={event => setPickerOpen(event.nativeEvent.newState === 'open')}>
                <strong>{ui.shortcuts}</strong>
                <button type="button" className="mw-keys-open" aria-haspopup="dialog" onClick={() => {
                    picker.current.hidePopover();
                    pickerButton.current.focus();
                    window.dispatchEvent(new Event('mawjood:shortcuts'));
                }}>{locale === 'ar' ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts'} <kbd>?</kbd></button>
                {shortcutIds.map(id => (
                    <label key={id}><input type="checkbox" checked={shown.includes(id)} onChange={event => {
                        const next = event.target.checked ? [...shown, id] : shown.filter(item => item !== id);
                        setPreferences(previous => ({ ...previous, shortcuts: { ...previous.shortcuts, [activePage]: next } }));
                    }} />{label(id)}</label>
                ))}
                <button type="button" onClick={resetPosition}>{ui.reset}</button>
            </div>
            <dialog className="owner-toolbar-dialog" aria-label={ui.search} ref={dialog} onClose={() => { setQuery(''); setRemote(null); }} onClick={event => {
                if (event.target !== event.currentTarget) return;
                const bounds = event.currentTarget.getBoundingClientRect();
                if (event.clientX < bounds.left || event.clientX > bounds.right ||
                    event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.current.close();
            }}>
                <header><strong>{ui.search}</strong><button type="button" onClick={() => dialog.current.close()}>{ui.close}</button></header>
                <div className="smart-medicine-query smart-medicine-inline">
                    <input ref={searchInput} type="search" aria-label={prompt} placeholder={prompt} value={query} maxLength={150}
                        onChange={event => setQuery(event.target.value)} />
                    {(searchEndpoint || ['inventory', 'stock-history'].includes(activePage)) && <SmartMedicineButton language={locale}
                        value={query} onResult={setQuery} />}
                </div>
                <div className="owner-toolbar-results" aria-busy={busy}>
                    {results.map(item => (
                        <button type="button" key={item.id} onClick={() => { dialog.current.close(); item.run(); }}>{item.name}</button>
                    ))}
                    {term && Object.entries(recordGroups).map(([section, title]) => {
                        const hits = currentResults?.data?.[section];
                        if (!hits?.length) return null;
                        return <section key={section} className="owner-toolbar-result-group" aria-label={title[locale === 'ar' ? 0 : 1]}>
                            <h3>{title[locale === 'ar' ? 0 : 1]}</h3>
                            {hits.map(hit => <button key={hit.id} type="button" onClick={() => {
                                dialog.current.close();
                                onSearchSelect?.({ id: hit.id, section });
                            }}>
                                <bdi>{hit[locale] || hit.en || hit.ar}</bdi>
                                <small dir="auto">{[section === 'customers' ? displayEmail(hit.detail) : hit.detail, hit['detail_' + locale]].filter(Boolean).join(' · ')}</small>
                            </button>)}
                        </section>;
                    })}
                    {busy && <Skeleton variant="notification" count={2} label={ui.loading} />}
                    {currentResults?.error && <p role="status"><button type="button" onClick={() => setRevision(value => value + 1)}>{ui.failed}</button></p>}
                    {term && !busy && !currentResults?.error && !results.length && !Object.values(currentResults?.data || {}).some(hits => hits.length) && <p>{ui.empty}</p>}
                </div>
            </dialog>
        </div>
    );
}
