import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router';

// Only parameters that actually switch screens belong here.
const views = {
    '/owner': ['view', 'today'],
    '/admin': ['section', 'dashboard'],
    '/my-profile': ['section', 'profile'],
    '/my-reservations': ['reservation', ''],
};

export default function usePageTransition() {
    const { pathname, search } = useLocation();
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
        const animation = content.animate([{ opacity: 0.3 }, { opacity: 1 }], {
            id: 'mawjood-page-enter', duration: 220, easing: 'cubic-bezier(.22,.68,.3,1)',
        });
        const cancel = () => animation.cancel();
        motion.addEventListener('change', cancel);
        return () => {
            motion.removeEventListener('change', cancel);
            cancel();
        };
    }, [screen]);
}
