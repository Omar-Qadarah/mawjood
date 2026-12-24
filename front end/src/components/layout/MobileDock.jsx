import { Children, useLayoutEffect, useRef } from 'react';
import './mobile-dock.css';

// Route changes can remount the dock. Keep just the last tab index in memory.
const previousTabs = new Map();

export default function MobileDock({ children, className, ...props }) {
    const nav = useRef(null);
    const items = Children.toArray(children);
    const expanded = items.findIndex(child => child.props['aria-expanded']);
    const active = expanded >= 0 ? expanded : items.findIndex(child => child.props['aria-current']);
    useLayoutEffect(() => {
        const prior = previousTabs.get(className);
        previousTabs.set(className, active);
        if (active < 0 || prior == null || prior < 0 || prior === active ||
            !matchMedia('(max-width: 730px) and (prefers-reduced-motion: no-preference)').matches) return;
        const tabs = nav.current.querySelectorAll(':scope > a, :scope > button');
        const center = tab => tab.offsetLeft + tab.offsetWidth / 2;
        const dx = center(tabs[prior]) - center(tabs[active]);
        const indicator = nav.current.querySelector('.dock-indicator');
        const motion = indicator.animate([
            { transform: 'translateX(' + dx + 'px)', opacity: .65 },
            { transform: 'translateX(0)', opacity: active === 2 ? 0 : 1 },
        ], { duration: 210, easing: 'cubic-bezier(.2,.72,.25,1)' });
        return () => motion.cancel();
    }, [active, className]);

    return <nav ref={nav} className={'mobile-dock ' + className} {...props}>
        {children}
        {active >= 0 && <i aria-hidden="true" className="dock-indicator" style={{ gridColumn: (active + 1) + " / span 1" }} />}
    </nav>;
}
