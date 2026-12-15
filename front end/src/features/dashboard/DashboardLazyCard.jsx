import Skeleton from '../../components/Skeleton.jsx';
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
    const placeholder = <Skeleton variant="chart" label={label} />;
    return <div className="dashboard-lazy" ref={root}>{visible ? <Suspense fallback={placeholder}>{children}</Suspense> : placeholder}</div>;
}
