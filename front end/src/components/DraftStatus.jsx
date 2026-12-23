import { useSyncExternalStore } from 'react';
import { syncState, subscribeSync } from '../services/draftSync';
import './DraftStatus.css';

const labels = {
    waiting: ['بانتظار الاتصال', 'Waiting for connection'],
    saving: ['جارٍ الحفظ…', 'Saving…'],
    saved: ['تم حفظ المسودة', 'Draft saved'],
    local: ['محفوظ على الجهاز فقط', 'Saved on this device only'],
    conflict: ['تعارض في المسودة', 'Draft conflict'],
};

export default function DraftStatus({ language, slot }) {
    const state = useSyncExternalStore(subscribeSync, () => syncState(slot));
    return <span role="status" aria-atomic="true" className="mw-sync" data-sync={state}>
        {state && labels[state][language === 'ar' ? 0 : 1]}
    </span>;
}
