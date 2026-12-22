import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// Only parameters that actually switch screens belong here.
const views = {
    '/owner': ['view', 'today'],
    '/admin': ['section', 'dashboard'],
    '/my-profile': ['section', 'profile'],
    '/my-reservations': ['reservation', ''],
};

export default function usePageTransition() {
    const { pathname, search } = useLocation();
    const direction = useNavigationType();
    const view = views[pathname];
    const section = view ? new URLSearchParams(search).get(view[0]) || view[1] : '';
    const screen = pathname + ':' + section;
    const previous = useRef(screen);

    useLayoutEffect(() => {
        if (previous.current === screen) return;
        previous.current = screen;

        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (motion.matches || document.hidden) return;

        // Keep fixed elements, anchor positions and scroll restoration unchanged.
        const content = document.querySelector('#app main:not([hidden])')
            ?? document.querySelector('#reservation-content, #directory-content, #pharmacy-content');
        if (!content?.animate) return;
        const animation = content.animate([{ opacity: 0.52 }, { opacity: 1 }], {
            id: 'mawjood-page-enter', duration: 200, easing: 'cubic-bezier(.22,.68,.3,1)',
        });
        const offset = direction === 'POP' ? -8 : 8;
        let title;
        let observer;
        let timeout;
        function enterTitle() {
            const heading = content.querySelector('h1:not(.sr-only), [data-page-title]');
            if (!heading) return;
            observer?.disconnect();
            title = heading.animate([
                { transform: 'translateY(' + offset + 'px)', opacity: .4 },
                { transform: 'translateY(0)', opacity: 1 },
            ], { id: 'mawjood-title-enter', duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)' });
        }
        enterTitle();
        // Lazy routes may mount the heading just after the page shell.
        if (!title) {
            observer = new MutationObserver(enterTitle);
            observer.observe(content, { childList: true, subtree: true });
            timeout = setTimeout(() => observer.disconnect(), 350);
        }
        const cancel = () => {
            clearTimeout(timeout);
            observer?.disconnect();
            animation.cancel();
            title?.cancel();
        };
        motion.addEventListener('change', cancel);
        return () => {
            motion.removeEventListener('change', cancel);
            cancel();
        };
    }, [screen, direction]);
}
