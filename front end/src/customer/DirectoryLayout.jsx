import { useLayoutEffect, useRef, useState } from 'react';
import './directory-layout.css';

export function useDirectoryLayout() {
    const [list, setList] = useState(false);
    const grid = useRef(null);
    const previous = useRef(list);
    useLayoutEffect(() => {
        if (previous.current === list) return;
        previous.current = list;
        if (!grid.current || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const limit = innerWidth < 600 ? (list ? 4 : 2) : 8;
        const running = [];
        for (const card of grid.current.children) {
            if (running.length === limit) break;
            running.push(card.animate(
                [{ opacity: .55, translate: '0 6px' }, { opacity: 1, translate: '0 0' }],
                { id: 'directory-layout', duration: 175, delay: running.length * 12, fill: 'backwards', easing: 'ease-out' },
            ));
        }
        return () => {
            running.forEach(animation => animation.cancel());
        };
    }, [list]);
    return { list, setList, grid };
}

export function DirectoryLayout({ language, list, setList }) {
    const ar = language === 'ar';
    return <div className="directory-layout" role="group" aria-label={ar ? 'طريقة العرض' : 'Layout'}>
        {[false, true].map(mode => {
            const label = mode ? (ar ? 'قائمة' : 'List') : (ar ? 'بطاقات' : 'Cards');
            return <button type="button" key={label} title={label} aria-label={label}
                aria-pressed={list === mode} onClick={() => setList(mode)}>
                <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path d={mode ? 'M2 4h2m3 0h11M2 10h2m3 0h11M2 16h2m3 0h11' : 'M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h6v6h-6z'} />
                </svg>
            </button>;
        })}
    </div>;
}
