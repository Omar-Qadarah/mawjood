import { useEffect, useRef, useState } from 'react';

export default function AdminCircularChart({ slices, kind, language, format }) {
    const [active, select] = useState(null);
    const root = useRef(null);
    const total = slices.reduce((sum, slice) => sum + slice[1], 0);
    const percent = new Intl.NumberFormat(language === 'ar' ? 'ar-JO' : 'en', { style: 'percent', maximumFractionDigits: 1 });
    let offset = 0;

    useEffect(() => {
        const clear = event => { if (!root.current?.contains(event.target)) select(null); };
        document.addEventListener('pointerdown', clear);
        return () => document.removeEventListener('pointerdown', clear);
    }, []);

    if (!total) return <p className="overview-empty">{language === 'ar' ? 'لا توجد قيم لعرضها.' : 'No values to display.'}</p>;

    const descriptions = slices.map(([name, number]) => [name, format(number), percent.format(number / total)].join(' · '));
    const events = index => ({
        onPointerEnter: event => { if (event.pointerType === 'mouse') select(index); },
        onPointerLeave: event => { if (event.pointerType === 'mouse') select(null); },
        onClick: event => { if (event.nativeEvent.pointerType !== 'mouse') select(index); },
    });

    return <div className="admin-circular" ref={root} onKeyDown={event => { if (event.key === 'Escape') select(null); }}>
        <div className="admin-circular-disc">
            <svg viewBox="0 0 100 100" aria-hidden="true">
                {slices.map(([name, number], index) => {
                    const span = number / total * 100;
                    const start = offset;
                    offset += span;
                    const gap = span === 100 ? 0 : Math.min(.5, span / 8);
                    return span > 0 && <circle key={name} cx="50" cy="50" r="25" pathLength="100" fill="none"
                        stroke={'var(--dash-slice-' + (index + 1) + ')'} strokeWidth="50"
                        strokeDasharray={(span - gap) + ' ' + (100 - span + gap)} strokeDashoffset={-start}
                        opacity={active === null || active === index ? 1 : .36} data-selected={active === index || undefined} {...events(index)} />;
                })}
            </svg>
            {kind === 'donut' && <strong className="admin-donut-center">{format(total)}</strong>}
            {active !== null && <div className="admin-circular-tip" role="status">{descriptions[active]}</div>}
        </div>
        <ul>{slices.map(([name, number], index) => <li key={name}>
            <button type="button" aria-label={descriptions[index]} aria-pressed={active === index}
                onFocus={event => { if (event.currentTarget.matches(':focus-visible')) select(index); }}
                onBlur={event => { if (!root.current?.contains(event.relatedTarget)) select(null); }} {...events(index)}>
                <i aria-hidden="true" style={{ background: 'var(--dash-slice-' + (index + 1) + ')' }} />{name}<b>{format(number)}</b>
            </button>
        </li>)}</ul>
    </div>;
}
