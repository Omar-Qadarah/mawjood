import { memo, useEffect, useRef, useState } from 'react';
import Toast from '../../components/Toast.jsx';
import { usePendingReservations } from '../../api/ownerApi.js';

function IncomingReservations({ records, useList, activePharmacy, language, onOpen }) {
    const pending = usePendingReservations(!useList, activePharmacy);
    const rows = useList ? records : pending.data;
    const seen = useRef(null);
    const [queue, setQueue] = useState([]);

    useEffect(() => {
        if (!rows) return;
        const requests = rows.filter(row => row.state === 'pending');
        const ids = new Set(requests.map(row => row.id));
        if (seen.current) {
            const added = requests.filter(row => !seen.current.has(row.id));
            if (added.length || queue.some(row => !ids.has(row.id))) {
                setQueue(previous => previous.filter(row => ids.has(row.id)).concat(added));
            }
        }
        seen.current = ids;
    }, [rows, queue]);

    const first = queue[0];
    if (!first) return null;
    const dismiss = () => setQueue(previous => previous.filter(row => row.id !== first.id));
    return <Toast key={first.id} tone="info" onDismiss={dismiss}>
        <button type="button" className="incoming-reservation-link" onClick={() => { dismiss(); onOpen(first.id); }}>
            {language === 'ar' ? 'طلب حجز جديد' : 'New reservation request'} · <bdi>{first.code}</bdi>
        </button>
    </Toast>;
}

export default memo(IncomingReservations);
