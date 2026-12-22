import { flushSync } from 'react-dom';
import './styles/themeWipe.css';

let active;

export default function wipeTheme(event, changeTheme) {
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        changeTheme();
        return;
    }

    const button = event.currentTarget;
    const icon = button.querySelector('.reference-theme-icon, svg') ?? button;
    const { left, top, width, height } = button.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
    const root = document.documentElement;

    active?.transition.skipTransition();
    active?.icon.classList.remove('ink-switch');
    const current = button.closest('[data-theme]')?.dataset.theme ?? root.dataset.customerTheme;
    root.classList.toggle('theme-milk', current === 'dark');
    icon.classList.add('ink-switch');
    root.style.setProperty('--ink-x', `${x}px`);
    root.style.setProperty('--ink-y', `${y}px`);
    root.style.setProperty('--theme-radius', `${radius}px`);
    root.classList.add('theme-wipe');

    // Commit the new theme before the browser captures the second snapshot.
    const transition = document.startViewTransition(() => flushSync(changeTheme));
    active = { transition, icon };
    transition.ready.catch(() => {}); // A second click can skip the first animation.
    transition.finished.finally(() => {
        if (active?.transition !== transition) return;
        icon.classList.remove('ink-switch');
        active = null;
        root.classList.remove('theme-wipe', 'theme-milk');
        root.style.removeProperty('--ink-x');
        root.style.removeProperty('--ink-y');
        root.style.removeProperty('--theme-radius');
    });
}
