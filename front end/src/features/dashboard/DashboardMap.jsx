import { useEffect, useRef, useState } from 'react';
import geometry from './jordanGeometry.json';
import { regions } from './dashboardData.js';

export default function DashboardMap({ language, selected, onSelect, counts, atlas, revenueMode, renderStats, legend }) {
    const [hover, setHover] = useState('');
    const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
    const drag = useRef(null);
    const canvas = useRef(null);
    const t = (ar, en) => language === 'ar' ? ar : en;
    const number = new Intl.NumberFormat(language === 'ar' ? 'ar-JO' : 'en');
    const current = hover || selected;
    const stats = counts[current] || { bookings: 0, pickedUp: 0 };

    function zoom(factor) {
        setView(previous => {
            const scale = Math.min(4, Math.max(1, previous.scale * factor));
            return { scale, x: scale === 1 ? 0 : previous.x, y: scale === 1 ? 0 : previous.y };
        });
    }

    useEffect(() => {
        const element = canvas.current;
        const wheel = event => {
            if (!event.ctrlKey && !event.metaKey) return;
            event.preventDefault();
            zoom(event.deltaY < 0 ? 1.18 : 1 / 1.18);
        };
        element.addEventListener('wheel', wheel, { passive: false });
        return () => element.removeEventListener('wheel', wheel);
    }, []);

    function panWithKeyboard(event) {
        const delta = { ArrowUp: [0, 24], ArrowDown: [0, -24], ArrowLeft: [24, 0], ArrowRight: [-24, 0] }[event.key];
        if (!delta && event.key !== 'Home') return;
        event.preventDefault();
        if (!delta) setView({ scale: 1, x: 0, y: 0 });
        else setView(previous => {
            const limit = 13 + (previous.scale - 1) * 170;
            const clamp = value => Math.max(-limit, Math.min(limit, value));
            return { ...previous, x: clamp(previous.x + delta[0]), y: clamp(previous.y + delta[1]) };
        });
    }

    function start(event) {
        if (event.button !== 0 || event.target.closest('button')) return;
        if (event.target.dataset.mapRegion) event.preventDefault();
        drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, view, region: event.target.dataset.mapRegion };
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function move(event) {
        const start = drag.current;
        if (!start || start.pointer !== event.pointerId) return;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        if (Math.hypot(dx, dy) < 5 && !start.moved) return;
        start.moved = true;
        canvas.current.dataset.dragging = '';
        const bounds = event.currentTarget.getBoundingClientRect();
        const ratio = Math.min(bounds.width / 440, bounds.height / 420);
        const limit = 13 + (start.view.scale - 1) * 170;
        const clamp = value => Math.max(-limit, Math.min(limit, value));
        setView({ ...start.view, x: clamp(start.view.x + dx / ratio), y: clamp(start.view.y + dy / ratio) });
        setHover('');
    }

    function end(event) {
        const start = drag.current;
        drag.current = null;
        delete canvas.current.dataset.dragging;
        if (event.type === 'pointerup' && start?.region && !start.moved) onSelect(start.region === selected ? '' : start.region);
    }

    return <>
        <div className="overview-map-canvas" data-revenue-mode={revenueMode || undefined} ref={canvas} tabIndex={0} onKeyDown={panWithKeyboard} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
            <div className="overview-map-scene">
                <svg className="overview-map-layer" viewBox="0 0 440 420" aria-label={t('خريطة الأردن بحدود المحافظات', 'Map of Jordan with governorate boundaries')}>
                    <g transform={`translate(${220 + view.x} ${210 + view.y}) scale(${view.scale}) translate(-220 -210)`}>
                        {geometry.areas.map((area, index) => <path key={area.id} d={area.path} data-map-region={area.id}
                            data-map-active={selected === area.id || undefined} data-map-hover={hover === area.id || undefined}
                            data-map-filled={atlas?.[area.id]?.filled || undefined}
                            style={{ '--area-fill': ['#e1e6e2', '#e8ebe7', '#e4e9e5'][index % 3], '--map-intensity': atlas?.[area.id]?.intensity !== undefined ? atlas[area.id].intensity + '%' : undefined }}
                            stroke="var(--map-border)" strokeWidth="1.4" role="button" tabIndex={0}
                            aria-label={regions[area.id]?.[language === 'ar' ? 0 : 1]} aria-pressed={selected === area.id}
                            onPointerEnter={event => { if (event.pointerType === 'mouse' && !drag.current) setHover(area.id); }}
                            onPointerLeave={() => setHover('')}
                            onKeyDown={event => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    onSelect(selected === area.id ? '' : area.id);
                                }
                            }} />)}
                        <path d={geometry.edge} fill="none" stroke="var(--map-outline)" strokeWidth="1.2" />
                    </g>
                </svg>
            </div>
            <div className="overview-map-controls">
                <button type="button" disabled={view.scale >= 4} onClick={() => zoom(1.35)} aria-label={t('تكبير الخريطة', 'Zoom in')}>+</button>
                <button type="button" disabled={view.scale <= 1} onClick={() => zoom(1 / 1.35)} aria-label={t('تصغير الخريطة', 'Zoom out')}>−</button>
                <button type="button" onClick={() => setView({ scale: 1, x: 0, y: 0 })} aria-label={t('إعادة ضبط الخريطة', 'Reset map')}>↺</button>
            </div>
        </div>
        <div className="overview-map-summary">
            {legend}
            <select className="overview-period" value={selected} onChange={event => onSelect(event.target.value)} aria-label={t('اختيار المحافظة', 'Choose a governorate')}>
                <option value="">{atlas ? t('جميع المحافظات', 'All governorates') : t('اختر محافظة', 'Choose a governorate')}</option>
                {Object.entries(regions).map(([key, names]) => <option key={key} value={key}>{names[language === 'ar' ? 0 : 1]}</option>)}
            </select>
            <div className={`overview-map-stats${current || renderStats ? '' : ' overview-map-prompt'}`} aria-live={hover ? 'off' : 'polite'}>
                {renderStats ? renderStats(current, hover) : current ? <><strong>{regions[current][language === 'ar' ? 0 : 1]}</strong><span>{t('الحجوزات', 'Reservations')}<b>{number.format(stats.bookings)}</b></span>
                    <span>{t('الاستلامات', 'Pickups')}<b>{number.format(stats.pickedUp)}</b></span></>
                    : t('اختر محافظة لعرض الحجوزات وعمليات الاستلام فيها.', 'Select a governorate to see its reservations and pickups.')}
            </div>
        </div>
        <a className="overview-map-credit" href="https://code.highcharts.com/mapdata/countries/jo/jo-all.topo.json" target="_blank" rel="noreferrer">Natural Earth / Highsoft</a>
    </>;
}
