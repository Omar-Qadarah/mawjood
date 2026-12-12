import { useRef, useState } from 'react';

const fit = { scale: 1, x: 0, y: 0 };

export default function PrescriptionImageViewport({ source, regions, showHighlights, reading, language, photoLabel }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    const [view, setView] = useState(fit);
    const drag = useRef(null);
    const stage = useRef(null);
    function update(scale, x, y) {
        const element = stage.current;
        const horizontal = element.clientWidth * (scale - 1) / 2;
        const vertical = element.clientHeight * (scale - 1) / 2;
        setView({ scale, x: Math.max(-horizontal, Math.min(horizontal, x)), y: Math.max(-vertical, Math.min(vertical, y)) });
    }
    function zoom(change) {
        update(Math.max(1, Math.min(4, view.scale + change)), view.x, view.y);
    }
    return <>
        <div className="prescription-preview-stage reference-scan-viewport" ref={stage} aria-busy={reading}
            onPointerDown={event => {
                if (view.scale <= 1 || event.button !== 0) return;
                drag.current = { id: event.pointerId, x: event.clientX - view.x, y: event.clientY - view.y };
                event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
                if (drag.current?.id !== event.pointerId) return;
                update(view.scale, event.clientX - drag.current.x, event.clientY - drag.current.y);
            }} onLostPointerCapture={() => { drag.current = null; }} data-pannable={view.scale > 1 || undefined}>
            <div className="prescription-preview-photo" style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.scale})` }}>
                <img src={source} alt={photoLabel} draggable={false} />
                {reading && <div className="prescription-scan-effect" aria-hidden="true" />}
                {showHighlights && regions.map(({ box: [top, left, bottom, right] }, index) => <div key={index}
                    className="prescription-text-region" aria-hidden="true"
                    style={{ top: `${top / 10}%`, left: `${left / 10}%`, width: `${(right - left) / 10}%`, height: `${(bottom - top) / 10}%` }} />)}
            </div>
        </div>
        <div className="reference-scan-zoom" role="group" aria-label={t('عرض الصورة', 'Image view')}>
            <button type="button" className="button secondary" disabled={view.scale <= 1}
                aria-label={t('تصغير الصورة', 'Zoom out')} onClick={() => zoom(-.25)}>−</button>
            <button type="button" className="button secondary" aria-label={t('ملاءمة الصورة', 'Fit image')}
                onClick={() => setView(fit)}><bdi>{Math.round(view.scale * 100)}%</bdi></button>
            <button type="button" className="button secondary" disabled={view.scale >= 4}
                aria-label={t('تكبير الصورة', 'Zoom in')} onClick={() => zoom(.25)}>+</button>
        </div>
    </>;
}
