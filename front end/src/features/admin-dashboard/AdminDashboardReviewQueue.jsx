import { useLayoutEffect, useRef, useState } from 'react';
import { reviewCopy, reviewPharmacy } from '../admin-review/reviewCopy.js';

export default function AdminDashboardReviewQueue({ rows, language, formatDate, disabled, onSelect }) {
    const list = useRef(null);
    const [capacity, setCapacity] = useState(0);

    useLayoutEffect(() => {
        const element = list.current;
        const measure = () => {
            const rowHeight = parseFloat(getComputedStyle(element).getPropertyValue('--admin-queue-row-height'));
            setCapacity(Math.floor(element.clientHeight / rowHeight));
        };
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        measure();
        return () => observer.disconnect();
    }, []);

    return <div className="admin-dashboard-queue" ref={list}>
        {rows.length ? rows.slice(0, capacity).map(row => (
            <button key={row.id} type="button" className="overview-entry" disabled={disabled} onClick={() => onSelect(row.id)}>
                <span><strong><bdi>{reviewPharmacy(row, language)}</bdi></strong><small>{reviewCopy[language][row.type]}</small></span>
                <time dateTime={row.submitted_at}>{formatDate(new Date(row.submitted_at))}</time>
            </button>
        )) : <p className="overview-empty">{language === 'ar' ? 'لا توجد طلبات قيد المراجعة.' : 'No requests are pending review.'}</p>}
    </div>;
}
