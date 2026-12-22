import { useEffect, useRef } from 'react';

const prefix = 'mawjood.review.' + (window.mawjood.settings.accountId ?? 'guest') + '.';

export function forgetReview(pharmacy) {
    try { sessionStorage.removeItem(prefix + pharmacy); } catch { /* Optional storage */ }
}

export default function useReviewPosition(dialog, pharmacy, ready) {
    const checkpoint = useRef(null);
    const restored = useRef(false);
    useEffect(() => {
        if (!ready || !dialog.current) return;
        const body = dialog.current.querySelector('.draft-body');
        if (!body) return;
        const key = prefix + pharmacy;
        if (!restored.current) {
            restored.current = true;
            try {
                const saved = JSON.parse(sessionStorage.getItem(key));
                if (saved?.section === 'payment' || saved?.section === 'documents') {
                    const target = body.querySelector('.draft-' + saved.section);
                    target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
                } else if (Number.isFinite(saved?.top)) body.scrollTop = saved.top;
            } catch { /* Start at the top. */ }
        }
        function save() {
            const top = body.scrollTop;
            const bottom = body.getBoundingClientRect().bottom;
            const section = top > 0 && ['payment', 'documents'].find(name =>
                body.querySelector('.draft-' + name)?.getBoundingClientRect().top < bottom - 10);
            try { sessionStorage.setItem(key, JSON.stringify({ top, section })); } catch { /* Optional storage */ }
        }
        checkpoint.current = save;
        let timer;
        function defer() { clearTimeout(timer); timer = setTimeout(save, 120); }
        body.addEventListener('scroll', defer);
        window.addEventListener('pagehide', save);
        return () => {
            checkpoint.current = null;
            clearTimeout(timer);
            body.removeEventListener('scroll', defer);
            window.removeEventListener('pagehide', save);
        };
    }, [dialog, pharmacy, ready]);
    return () => checkpoint.current?.();
}
