import { flushSync } from 'react-dom';
import './styles/themeWipe.css';

let active;

export default function wipeTheme(event, changeTheme) {
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        changeTheme();
        return;
    }

    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
    const root = document.documentElement;

    active?.skipTransition();
    root.style.setProperty('--theme-origin', `${x}px ${y}px`);
    root.style.setProperty('--theme-radius', `${radius}px`);
    root.classList.add('theme-wipe');

    // Commit the new theme before the browser captures the second snapshot.
    const transition = document.startViewTransition(() => flushSync(changeTheme));
    active = transition;
    transition.ready.catch(() => {}); // A second click can skip the first animation.
    transition.finished.finally(() => {
        if (active !== transition) return;
        active = null;
        root.classList.remove('theme-wipe');
        root.style.removeProperty('--theme-origin');
        root.style.removeProperty('--theme-radius');
    });
}
