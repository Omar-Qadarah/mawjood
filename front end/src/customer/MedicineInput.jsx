import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { request } from '../services/laravel';
import { MedicinePackageImage } from './CatalogCard';
import { directoryImage } from './directoryImage';
import { loadRecent, clearRecent } from './recentSearches';
import { medicineMatches } from './medicineMatches';
import './medicine-input.css';

let indexRequest;
let expires = 0;
function catalog() {
    if (!indexRequest || Date.now() >= expires) {
        expires = Date.now() + 300000;
        indexRequest = request('/medicines/suggestions').then(result => result.items)
            .catch(() => { indexRequest = null; return []; });
    }
    return indexRequest;
}

export default function MedicineInput({ language, onPick, enabled = true, syncRecent, onChange, inputRef, ...props }) {
    const id = useId();
    const panel = useRef(null);
    const [field, setField] = useState(null);
    const [text, setText] = useState('');
    const [recent, setRecent] = useState([]);
    const [items, setItems] = useState([]);
    const [active, setActive] = useState(-1);
    const query = (props.value ?? text).trim();
    const history = !query;
    const ar = language === 'ar';
    const ready = Boolean(field && query.length >= 2);
    useEffect(() => {
        if (!ready) {
            if (Date.now() >= expires && items.length) setItems([]);
            return;
        }
        let live = true;
        catalog().then(data => { if (live) setItems(data); });
        return () => { live = false; };
    }, [ready]);
    const rows = !field ? [] : history ? recent.map(term => ({ term })) : medicineMatches(items, query, language);
    const open = rows.length > 0;
    useLayoutEffect(() => {
        if (!open) return;
        const viewport = window.visualViewport;
        function place() {
            const box = (field.form || field).getBoundingClientRect();
            const top = viewport?.offsetTop || 0;
            const bottom = top + (viewport?.height || innerHeight);
            const up = bottom - box.bottom < 230 && box.top - top > bottom - box.bottom;
            const width = Math.min(Math.max(280, box.width), innerWidth - 20, 620);
            Object.assign(panel.current.style, {
                width: width + 'px',
                left: Math.max(10, Math.min(innerWidth - width - 10, box.left + (box.width - width) / 2)) + 'px',
                top: (up ? box.top - 6 : box.bottom + 6) + 'px',
                transform: up ? 'translateY(-100%)' : '',
                maxHeight: Math.max(0, Math.min(366, (up ? box.top - top : bottom - box.bottom) - 16)) + 'px',
                visibility: box.bottom < top || box.top > bottom ? 'hidden' : '',
            });
        }
        place();
        const targets = [window, viewport].filter(Boolean);
        for (const target of targets) {
            target.addEventListener('resize', place);
            target.addEventListener('scroll', place);
        }
        return () => {
            for (const target of targets) {
                target.removeEventListener('resize', place);
                target.removeEventListener('scroll', place);
            }
        };
    }, [field, open]);
    useLayoutEffect(() => {
        if (active >= 0) document.getElementById(id + active)?.scrollIntoView({ block: 'nearest' });
        else if (panel.current) panel.current.scrollTop = 0;
    }, [active, query]);

    function focus(event) {
        if (!enabled || field) return;
        const terms = loadRecent();
        setRecent(terms);
        syncRecent?.(terms);
        setField(event.currentTarget);
        setText(event.currentTarget.value);
        setActive(-1);
    }
    function pick(term) {
        field.blur();
        onPick(term);
    }
    function keyDown(event) {
        if (!open || event.nativeEvent.isComposing) return;
        const key = event.key;
        if (key === 'Escape') setField(null);
        else if (key === 'Enter' && rows[active]) pick(rows[active].term);
        else if (key === 'ArrowDown') setActive((active + 1) % rows.length);
        else if (key === 'ArrowUp') setActive(active <= 0 ? rows.length - 1 : active - 1);
        else return;
        event.preventDefault();
    }
    const label = history ? (ar ? 'آخر عمليات البحث' : 'Recent searches')
        : rows[0]?.rank === 2 ? (ar ? 'هل تقصد؟' : 'Did you mean?') : (ar ? 'الأدوية' : 'Medicines');
    if (!enabled) return <input {...props} ref={inputRef} onChange={onChange} />;
    return <>
        <input {...props} ref={inputRef} autoComplete="off" role="combobox" aria-autocomplete="list"
            aria-controls={open ? id : undefined} aria-expanded={open}
            aria-activedescendant={rows[active] ? id + active : undefined}
            onFocus={focus} onClick={focus} onBlur={event => {
                if (!panel.current?.contains(event.relatedTarget)) setField(null);
            }} onKeyDown={keyDown}
            onChange={event => { focus(event); setText(event.target.value); setActive(-1); onChange?.(event); }} />
        {open && createPortal(<div className="medicine-hints" ref={panel} dir={ar ? 'rtl' : 'ltr'}
            onMouseDown={event => event.preventDefault()}>
            <div>{label}</div>
            <div role="listbox" id={id} aria-label={label}>
                {rows.map(({ term, photo, strength }, i) => <div key={term + i} id={id + i} role="option"
                    aria-selected={active === i} onClick={() => pick(term)}>
                    {!history && <MedicinePackageImage maxWidth={72} photo={directoryImage(photo)} decoding="async" />}
                    <bdi>{term}</bdi>{strength && <small dir="ltr">{strength}</small>}
                </div>)}
            </div>
            {history && <button type="button" onBlur={event => {
                if (event.relatedTarget !== field) setField(null);
            }} onClick={() => { field.focus(); clearRecent(); setRecent([]); syncRecent?.([]); }}>
                {ar ? 'مسح السجل' : 'Clear history'}
            </button>}
        </div>, document.body)}
    </>;
}
