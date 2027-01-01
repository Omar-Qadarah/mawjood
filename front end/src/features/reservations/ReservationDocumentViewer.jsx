import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const initial = { zoom: 1, x: 0, y: 0 };

export default function ReservationDocumentViewer({ name, kind, language, reservationCode, medicines, source, live, canReview, onClose, onReview }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const dialog = useRef(null), stage = useRef(null), photo = useRef(null);
    const pointers = useRef(new Map());
    const [view, setView] = useState(initial);
    const [dragging, setDragging] = useState(false);
    const [imageState, setImageState] = useState(live && !source ? 'error' : 'loading');
    const [attempt, retry] = useState(0);
    const ready = imageState === 'ready';

    useLayoutEffect(() => {
        const modal = dialog.current;
        modal.showModal();
        return () => modal.close();
    }, []);

    function transform(next) {
        if (!photo.current?.naturalWidth) return initial;
        const width = stage.current.clientWidth, height = stage.current.clientHeight;
        const aspect = photo.current.naturalWidth / photo.current.naturalHeight || 1.6;
        const x = Math.max(0, (Math.min(width, height * aspect) * next.zoom - width) / 2);
        const y = Math.max(0, (Math.min(height, width / aspect) * next.zoom - height) / 2);
        return { zoom: next.zoom, x: Math.max(-x, Math.min(x, next.x)), y: Math.max(-y, Math.min(y, next.y)) };
    }

    function zoomFromButton(factor) {
        stage.current?.focus({ preventScroll: true });
        changeZoom(factor);
    }

    function changeZoom(factor, from = [0, 0], to = from) {
        setView(previous => {
            const zoom = Math.max(1, Math.min(5, previous.zoom * factor));
            const scale = zoom / previous.zoom;
            return transform({ zoom, x: to[0] + (previous.x - from[0]) * scale, y: to[1] + (previous.y - from[1]) * scale });
        });
    }

    function point(event) {
        const bounds = stage.current.getBoundingClientRect();
        return [event.clientX - bounds.left - bounds.width / 2, event.clientY - bounds.top - bounds.height / 2];
    }

    useEffect(() => {
        const element = stage.current;
        function wheel(event) {
            if (!event.deltaY || !photo.current?.naturalWidth) return;
            event.preventDefault();
            changeZoom(event.deltaY < 0 ? 1.15 : 1 / 1.15, point(event));
        }
        element.addEventListener('wheel', wheel, { passive: false });
        return () => element.removeEventListener('wheel', wheel);
    }, []);

    function pan(x, y) {
        setView(previous => transform({ ...previous, x: previous.x + x, y: previous.y + y }));
    }

    function pointerDown(event) {
        if (!ready || event.button !== 0 || pointers.current.size >= 2) return;
        pointers.current.set(event.pointerId, point(event));
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
    }

    function pointerMove(event) {
        const previous = pointers.current.get(event.pointerId);
        if (!previous) return;
        const next = point(event);
        pointers.current.set(event.pointerId, next);
        const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
        if (!other) { pan(next[0] - previous[0], next[1] - previous[1]); return; }
        const distance = p => Math.hypot(p[0] - other[0], p[1] - other[1]);
        const center = p => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2];
        if (distance(previous) > 1) changeZoom(distance(next) / distance(previous), center(previous), center(next));
    }

    function pointerEnd(event) {
        pointers.current.delete(event.pointerId);
        if (!pointers.current.size) setDragging(false);
    }

    const safe = value => String(value || '').replace(/[<>&"']/g, '');
    const rtl = language === 'ar';
    const identity = kind === 'identity';
    const height = identity ? 260 : 350;
    const label = (value, y, size, color = '#171717') =>
        '<text x="' + (rtl ? 524 : 36) + '" y="' + y + '" font-size="' + size + '" fill="' + color +
        '" text-anchor="' + (rtl ? 'end' : 'start') + '">' + safe(value) + '</text>';
    const silhouette = '<g transform="translate(' + (rtl ? '40' : '398') +
        ' 105)" fill="#acacac"><rect width="120" height="113" rx="8" fill="#e4e4e4"/><circle cx="60" cy="40" r="19"/><path d="M22 96a38 38 0 0 1 76 0Z"/></g>';
    const lines = identity
        ? silhouette + label(t('نموذج للمستلم', 'Sample recipient'), 158, 23) +
            label(t('رقم الهوية •••• ٢٤٧١', 'ID ending 2471'), 192, 17, '#515151')
        : medicines.map((medicine, index) => label(medicine.name[language] + ' · ' + medicine.pack[language], 190 + index * 28, 18)).join('');
    const sample = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 ' + height +
        '" font-family="Arial,sans-serif"><rect width="560" height="' + height +
        '" rx="12" fill="#f8f8f6"/><path d="M36 112h488" stroke="#c2c2c2"/>' +
        label(t('نموذج توضيحي', 'Sample document'), 46, 16, '#515151') + label(name, 88, 30) + lines + '</svg>';

    return (
        <dialog className="owner-today-document" ref={dialog} aria-label={name} onCancel={event => { event.preventDefault(); onClose(); }}
            onClick={event => {
                if (event.target !== event.currentTarget) return;
                const rect = event.currentTarget.getBoundingClientRect();
                if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
            }}>
            <header className="owner-today-between"><h2>{name}</h2><button type="button" onClick={onClose} aria-label={t('إغلاق', 'Close')} data-portal-close="">×</button></header>
            <div className="owner-today-between owner-today-document-tools"><p className="owner-today-banner"><strong>{live || source ? name : t('نموذج توضيحي', 'Sample document')}</strong><bdi>{reservationCode}</bdi></p>
                <div className="owner-today-document-controls">
                    <button type="button" disabled={view.zoom <= 1} aria-label={t('تصغير الصورة', 'Zoom out')} onClick={() => zoomFromButton(1 / 1.25)}>−</button>
                    <bdi>{Math.round(view.zoom * 100)}%</bdi>
                    <button type="button" disabled={!ready || view.zoom >= 5} aria-label={t('تكبير الصورة', 'Zoom in')} onClick={() => zoomFromButton(1.25)}>+</button>
                    <button type="button" disabled={view.zoom === 1} onClick={() => { stage.current?.focus({ preventScroll: true }); setView(initial); }}>{t('ملاءمة', 'Fit')}</button>
                </div>
            </div>
            <div className="owner-today-document-stage" ref={stage} tabIndex={0} data-dragging={dragging} data-zoomed={view.zoom > 1}
                aria-label={t('صورة المستند', 'Document image')} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd}
                onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd} onKeyDown={event => {
                    if (!ready) return;
                    const direction = { ArrowLeft: [-32, 0], ArrowRight: [32, 0], ArrowUp: [0, -32], ArrowDown: [0, 32] }[event.key];
                    if (direction) pan(...direction);
                    else if (event.key === '+' || event.key === '=') changeZoom(1.25);
                    else if (event.key === '-') changeZoom(1 / 1.25);
                    else if (event.key === 'Home' || event.key === '0') setView(initial);
                    else return;
                    event.preventDefault();
                }}>
                {(source || !live) && imageState !== 'error' && <img key={attempt} ref={photo} alt={name} draggable={false}
                    src={source || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sample)}
                    onLoad={() => setImageState('ready')} onError={() => setImageState('error')}
                    style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')' }} />}
                {imageState === 'loading' && <div className="owner-document-state"><Skeleton variant="detail" label={t('جارٍ تحميل صورة المستند…', 'Loading the document image…')} /></div>}
                {imageState === 'error' && <div className="owner-document-state">
                    <Toast error>{t('تعذّر تحميل صورة المستند.', 'Could not load the document image.')}</Toast>
                    {source ? <button type="button" onClick={() => {
                        setView(initial);
                        setImageState('loading');
                        retry(value => value + 1);
                    }}>{t('إعادة المحاولة', 'Try again')}</button> : <button type="button" onClick={onClose}>{t('العودة إلى تفاصيل الحجز', 'Back to reservation details')}</button>}
                </div>}
            </div>
            {canReview && <div className="owner-today-actions"><button className="owner-today-primary" type="button" disabled={!ready} onClick={onReview}>{t('تمت المراجعة', 'Mark reviewed')}</button></div>}
        </dialog>
    );
}

