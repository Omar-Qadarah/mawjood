import { useCallback, useState } from 'react';

export function constrainedConnection() {
    const network = navigator.connection;
    return network?.saveData || ['slow-2g', '2g', '3g'].includes(network?.effectiveType);
}

// Native lazy loading can fetch several screens ahead and delay the next search.
// Keep the card geometry and badges in place while waiting for the image.
export function useDirectoryPhoto(priority) {
    const [near, setNear] = useState(() => !window.IntersectionObserver);
    const show = priority || near;
    const ref = useCallback(node => {
        if (!node || show) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                observer.disconnect();
                setNear(true);
            }
        }, { rootMargin: constrainedConnection() ? '450px 0px' : '650px 0px' });
        observer.observe(node);
        return () => observer.disconnect();
    }, [show]);
    return [ref, show];
}
