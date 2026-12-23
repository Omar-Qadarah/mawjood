import { useEffect } from 'react';
import { useNavigation } from 'react-router';
import './directoryMotion.css';

import { constrainedConnection } from './directoryNetwork';

export default function DirectoryMotion() {
    useEffect(() => {
        if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        // The shared wipe remains available while the embedded masks are warming.
        if (constrainedConnection()) return;
        import('./directoryInk.css').catch(() => {});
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
