import { useId, useRef, useState } from 'react';
import { Field, Icon, Notice } from '../admin/ui';
import { suggestMedicine } from '../services/smartMedicineSearch';

const copy = document.documentElement.lang === 'ar' ? {
    title: 'البحث الذكي', close: 'إغلاق', query: 'عبارة البحث', suggest: 'اقترح اسم الدواء',
    loading: 'جارٍ البحث…', medicine: 'اسم الدواء المقترح', search: 'اعثر على الصيدليات',
    retry: 'استخدم عبارة أخرى', local: 'يستخرج البحث الذكي اسم الدواء الذي تذكره ويصحح الأخطاء الإملائية محليًا.',
    review: 'تحقق من اسم الدواء وعدّله عند الحاجة قبل البحث.',
    missing: 'أدخل اسم دواء واحد أو مكوّن فعّال واحد.',
    unavailable: 'البحث الذكي غير متاح الآن. يمكنك استخدام البحث العادي.',
} : {
    title: 'Smart search', close: 'Close', query: 'Search phrase', suggest: 'Suggest medicine',
    loading: 'Looking up medicine…', medicine: 'Suggested medicine', search: 'Find pharmacies',
    retry: 'Use another phrase', local: 'Smart search uses local AI to identify a medicine you name and correct spelling.',
    review: 'Check the medicine name and edit it if needed before searching.',
    missing: 'Enter one medicine or active ingredient name.',
    unavailable: 'Smart search is unavailable. You can still use regular search.',
};

export default function SmartMedicineSearch({ initialQuery, onSearch }) {
    const dialog = useRef(null);
    const trigger = useRef(null);
    const pending = useRef(null);
    const titleId = useId();
    const [query, setQuery] = useState('');
    const [suggestion, setSuggestion] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    function open() {
        setQuery(initialQuery);
        setSuggestion(null);
        setError('');
        dialog.current.showModal();
    }

    async function submit(event) {
        event.preventDefault();
        if (suggestion !== null) {
            const name = suggestion.trim();
            if (name) {
                onSearch(name);
                dialog.current.close();
            }
            return;
        }

        const phrase = query.trim();
        if (!phrase || pending.current) return;
        const controller = new AbortController();
        pending.current = controller;
        setBusy(true);
        setError('');
        try {
            const { suggested_term } = await suggestMedicine(phrase, controller.signal);
            if (typeof suggested_term !== 'string' || !suggested_term.trim()) throw new Error();
            if (!controller.signal.aborted) setSuggestion(suggested_term);
        } catch (exception) {
            if (!controller.signal.aborted) setError(exception.code === 'no_medicine_named' ? copy.missing : copy.unavailable);
        } finally {
            if (pending.current === controller) {
                pending.current = null;
                setBusy(false);
            }
        }
    }

    return <>
        <button ref={trigger} type="button" className="button secondary medicine-smart-trigger" aria-haspopup="dialog"
            aria-label={copy.title} title={copy.title} onClick={open}>
            <Icon name="sparkles" /><span>{copy.title}</span>
        </button>
        <dialog ref={dialog} className="medicine-address-dialog medicine-smart-dialog" aria-labelledby={titleId} onClose={() => {
            pending.current?.abort();
            pending.current = null;
            setBusy(false);
            trigger.current?.focus();
        }}>
            <div className="medicine-filter-heading">
                <h2 id={titleId}>{copy.title}</h2>
                <button type="button" className="medicine-icon" aria-label={copy.close} onClick={() => dialog.current.close()}>
                    <Icon name="close" />
                </button>
            </div>
            <p className="medicine-meta">{suggestion === null ? copy.local : copy.review}</p>
            <Notice error>{error}</Notice>
            <form onSubmit={submit} aria-busy={busy}>
                {suggestion === null
                    ? <Field label={copy.query}><input key="query" dir="auto" required maxLength={150} value={query}
                        onChange={event => setQuery(event.target.value)} disabled={busy} /></Field>
                    : <Field label={copy.medicine}><input key="suggestion" dir="auto" required maxLength={100} value={suggestion}
                        onChange={event => setSuggestion(event.target.value)} /></Field>}
                <button className="button primary" disabled={busy || !(suggestion ?? query).trim()}>
                    {busy ? copy.loading : suggestion === null ? copy.suggest : copy.search}
                </button>
                {suggestion !== null && <button type="button" className="button secondary" onClick={() => setSuggestion(null)}>{copy.retry}</button>}
            </form>
        </dialog>
    </>;
}
