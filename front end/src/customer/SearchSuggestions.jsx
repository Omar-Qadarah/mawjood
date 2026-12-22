import { useEffect, useState } from 'react';
import { request } from '../services/laravel';
import { arabic, localizedName } from './medicineSearchLocale';

export default function SearchSuggestions({ search, onSelect }) {
    const [choices, setChoices] = useState([]);
    const prefix = search.trim().split(/\s+/)[0].slice(0, 3);
    useEffect(() => {
        if (prefix.length < 3 || prefix === search.trim()) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const response = await request('/medicines/catalog', {
                    query: { search: prefix, lang: arabic ? 'ar' : 'en' }, signal: controller.signal,
                });
                if (!controller.signal.aborted) setChoices([...new Set(response.data.map(localizedName))]
                    .filter(name => name && name.toLowerCase() !== search.trim().toLowerCase()).slice(0, 3));
            } catch { /* The directory link remains available. */ }
        }, 300);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [prefix, search]);
    if (!choices.length) return null;
    return <section className="mw-context-panel">
        <strong>{arabic ? 'أسماء مشابهة في الدليل' : 'Similar names in the directory'}</strong>
        <div>{choices.map(name => <button key={name} type="button" className="mw-context-action"
            onClick={() => onSelect(name)}><bdi>{name}</bdi></button>)}</div>
    </section>;
}
