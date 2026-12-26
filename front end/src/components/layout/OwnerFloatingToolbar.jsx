import toolbarStyles from '../../styles/OwnerFloatingToolbar.css?raw';
import ManagementDock from './ManagementDock';
import useMobileLayout from '../../customer/useMobileLayout';
import { useEffect, useId, useRef, useState } from 'react';
import { icons, copy, actionsByPage, actions } from './toolbarActions.js';
import useToolbarSearch from './useToolbarSearch.js';
import useToolbarDrag from './useToolbarDrag.js';
import ToolbarSearchDialog from './ToolbarSearchDialog.jsx';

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
    const [preferences, setPreferences] = useState(() => readPreferences(storageKey));
    const [size, setSize] = useState({ width: 0, height: 0, compact: false, phone: false });
    const [pickerOpen, setPickerOpen] = useState(false);
    const { setQuery, term, setRemote, query, busy, currentResults, setRevision } = useToolbarSearch({ searchEndpoint });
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

    const { dragging, startDrag, moveDrag, endDrag, moveWithKey, resetPosition } = useToolbarDrag({ margin, setPreferences, mode, travelX, travelY, picker, grip, layer, bar });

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
            <ToolbarSearchDialog {...{ ui, dialog, setQuery, setRemote, searchInput, prompt, query, searchEndpoint, activePage,
                locale, busy, results, term, currentResults, onSearchSelect, setRevision }} />
        </div>
    );
}
