import { useEffect, useRef, useState } from 'react';
import { Icon } from '../admin/ui';
import { suggestMedicine } from '../services/smartMedicineSearch';
import './smart-medicine-search.css';

const copy = document.documentElement.lang === 'ar' ? {
    title: 'البحث الذكي', empty: 'أدخل اسم الدواء للبحث.',
    loading: 'جارٍ البحث عن الدواء…',
    missing: 'لم نجد اسم دواء مطابقًا بوضوح. تحقّق من التهجئة أو أدخل اسم دواء واحد.',
    unavailable: 'البحث الذكي غير متاح الآن. يمكنك استخدام البحث العادي.',
} : {
    title: 'Smart search', empty: 'Enter a medicine name to search.',
    loading: 'Looking up medicine…',
    missing: 'No clear match. Check the spelling or enter one medicine or active ingredient name.',
    unavailable: 'Smart search is unavailable. You can still use regular search.',
};

export default function SmartMedicineSearch({ getInput, onSearch }) {
    const pending = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => () => pending.current?.abort(), []);

    async function search() {
        const field = getInput();
        const phrase = field.value.trim();
        if (!phrase) {
            setError(copy.empty);
            field.focus();
            return;
        }
        if (pending.current) return;

        const controller = new AbortController();
        const previousSearch = new URLSearchParams(window.location.search).get('search');
        pending.current = controller;
        setBusy(true);
        setError('');
        try {
            const { suggested_term } = await suggestMedicine(phrase, controller.signal);
            if (controller.signal.aborted || field.value.trim() !== phrase
                || new URLSearchParams(window.location.search).get('search') !== previousSearch) return;

            if (typeof suggested_term !== 'string' || !suggested_term.trim()) throw new Error();
            const term = suggested_term.trim();
            onSearch(term, term.toLowerCase() !== phrase.toLowerCase());
        } catch (exception) {
            if (!controller.signal.aborted) {
                setError(exception.code === 'no_medicine_named' ? copy.missing : copy.unavailable);
            }
        } finally {
            if (!controller.signal.aborted) setBusy(false);
            pending.current = null;
        }
    }

    return <>
        <button type="button" className="button secondary medicine-smart-trigger" aria-label={copy.title}
            title={copy.title} disabled={busy} aria-busy={busy} onClick={search}>
            <Icon name="sparkles" /><span>{copy.title}</span>
        </button>
        {busy && <p className="medicine-smart-feedback" role="status">{copy.loading}</p>}
        {error && <p className="medicine-smart-feedback medicine-smart-error" role="alert">{error}</p>}
    </>;
}
