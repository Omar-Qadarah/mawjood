import { useEffect, useRef, useState } from 'react';
import { suggestMedicine } from '../services/smartMedicineSearch';
import './smart-medicine-control.css';

export default function SmartMedicineButton({ language, value, onResult, disabled }) {
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const pending = useRef(null);
    const arabic = language === 'ar';
    const label = arabic ? 'البحث الذكي' : 'Smart search';

    useEffect(() => () => pending.current?.abort(), [value]);

    async function run(event) {
        const input = event.currentTarget.form?.elements.namedItem('search');
        const term = (value ?? input?.value ?? '').trim();
        if (term.length < 2 || !/\p{L}/u.test(term)) {
            setMessage(arabic ? 'أدخل اسم الدواء أولًا.' : 'Enter a medicine name first.');
            return;
        }
        pending.current?.abort();
        const controller = new AbortController();
        pending.current = controller;
        setBusy(true);
        setMessage('');
        try {
            const { suggested_term: corrected } = await suggestMedicine(term, controller.signal);
            if (controller.signal.aborted || (value == null && input?.value.trim() !== term)) return;
            if (corrected) onResult(corrected);
        } catch (error) {
            if (controller.signal.aborted) return;
            setMessage(error.code === 'no_medicine_named'
                ? (arabic ? 'لم نجد اسم دواء مطابقًا.' : 'No matching medicine name found.')
                : (arabic ? 'تعذّر تشغيل البحث الذكي. حاول مجددًا.' : 'Smart search is unavailable. Try again.'));
        } finally {
            if (pending.current === controller) setBusy(false);
        }
    }

    return <span className="smart-medicine-control">
        <button type="button" disabled={disabled || busy} aria-busy={busy} aria-label={label} title={label} onClick={run}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9.5 3l1.7 4.8L16 9.5l-4.8 1.7-1.7 4.8-1.7-4.8L3 9.5l4.8-1.7L9.5 3ZM18 13v8m-4-4h8" />
            </svg>
        </button>
        {(busy || message) && <span className="smart-medicine-message" role="status">
            {busy ? (arabic ? 'جارٍ التحقق من الاسم…' : 'Checking the medicine name…') : message}
        </span>}
    </span>;
}
