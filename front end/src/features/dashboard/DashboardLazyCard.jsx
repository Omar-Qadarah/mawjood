import { Suspense, useEffect, useRef, useState } from 'react';

export default function DashboardLazyCard({ children, label }) {
    const root = useRef(null);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            setVisible(true);
        }, { rootMargin: '120px' });
        observer.observe(root.current);
        return () => observer.disconnect();
    }, []);
    const placeholder = <div className="dashboard-loading" role="status" aria-label={label}><span /><span /><span /></div>;
    return <div className="dashboard-lazy" ref={root}>{visible ? <Suspense fallback={placeholder}>{children}</Suspense> : placeholder}</div>;
}
