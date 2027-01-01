import { useEffect } from 'react';
import { preload } from 'react-dom';
import { useNavigation } from 'react-router';
import './directoryMotion.css';
import ink from '../styles/themeInk.webp';
import milk from '../styles/themeMilk.webp';

import { constrainedConnection } from './directoryNetwork';

export default function DirectoryMotion() {
    useEffect(() => {
        if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (constrainedConnection()) return;
        // Keep the shared CSS fallback. Warm only the mask used by the next switch.
        const events = ['pointerover', 'focusin', 'pointerdown'];
        const stop = () => events.forEach(type => document.removeEventListener(type, warm));
        function warm(event) {
            if (!event.target.closest?.('.reference-header button[aria-pressed]')) return;
            stop();
            preload(document.documentElement.dataset.customerTheme === 'dark' ? milk : ink, { as: 'image', crossOrigin: 'anonymous' });
        }
        events.forEach(type => document.addEventListener(type, warm));
        return stop;
    }, []);

    const destination = useNavigation().location?.pathname;
    return <div className="directory-scene" data-destination={destination} aria-hidden="true">
        <div className="directory-art">
            <i className="directory-foliage" />
            <i className="directory-shade" />
            <i className="directory-lamp" data-side="left" />
            <i className="directory-lamp" />
            <i className="directory-lamp" data-side="right" />
            <i className="directory-capsule" />
        </div>
    </div>;
}
