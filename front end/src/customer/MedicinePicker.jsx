import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../services/laravel';
import { medicineForm } from '../features/admin-medicines/medicineDisplay.js';
import { medicinePackFormatters } from './medicine-pack-format';

const normalize = value => (value || '').trim().toLowerCase().replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه').replace(/[\u064b-\u065fـ]/g, '').replace(/\s+/g, ' ');
const pageSize = 24;

function prepare(packs, language) {
    const { strengthFor, sizeFor } = medicinePackFormatters(language);
    return packs.map(pack => {
        const names = [pack.name_en, pack.name_ar].filter(Boolean);
        const ingredients = pack.ingredients.flatMap(item => [item.name_en, item.name_ar]).filter(Boolean);
        return {
            pack, names: names.map(normalize), terms: [...names, ...ingredients].map(normalize),
            name: (language === 'ar' ? pack.name_ar : pack.name_en) || names[0],
            form: medicineForm(pack.dosage_form, language), strength: strengthFor(pack), size: sizeFor(pack),
        };
    });
}

function groupMatches(rows, text, strength, form) {
    const query = normalize(text);
    const groups = new Map();
    for (const row of rows) {
        if ((strength && row.strength !== strength) || (form && row.form !== form)) continue;
        if (query && !row.terms.some(term => term.includes(query))) continue;
        const key = JSON.stringify(row.names);
        if (!groups.has(key)) {
            const rank = row.names.includes(query) ? 0 : row.names.some(name => name.startsWith(query)) ? 1 : 2;
            groups.set(key, { rank, rows: [] });
        }
        groups.get(key).rows.push(row);
    }
    const result = [...groups.values()];
    if (query) result.sort((a, b) => a.rank - b.rank);
    return result.flatMap(group => group.rows.map(row => ({ ...row, group })));
}

export default function MedicinePicker({ matches, queryKey, arabic, selectedId, onPick, onClose, onLoaded }) {
    const dialog = useRef(null);
    const list = useRef(null);
    const [text, setText] = useState('');
    const [strength, setStrength] = useState('');
    const [form, setForm] = useState('');
    const [page, setPage] = useState(0);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const t = (ar, en) => arabic ? ar : en;
    const language = t('ar', 'en');
    const format = new Intl.NumberFormat(t('ar-JO', 'en-JO')).format;
    const pending = matches.last_page > 1;
    const rows = useMemo(() => prepare(matches.data, language), [matches.data, language]);
    const choices = useMemo(() => ({
        form: [...new Set(rows.map(row => row.form).filter(Boolean))],
        strength: [...new Set(rows.map(row => row.strength).filter(Boolean))],
    }), [rows]);
    const results = useMemo(() => groupMatches(rows, text, strength, form), [rows, text, strength, form]);
    const visible = results.slice(page * pageSize, (page + 1) * pageSize);

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    useEffect(() => {
        if (!pending) return;
        const controller = new AbortController();
        async function load() {
            const query = new URLSearchParams(queryKey);
            query.set('matches', 'only');
            query.set('matches_per_page', '200');
            const packs = new Map();
            for (let number = 1; ; number++) {
                query.set('matches_page', number);
                const { matches: batch } = await request('/medicines/search', { query, signal: controller.signal });
                if (controller.signal.aborted) return;
                for (const item of batch.data) packs.set(item.id, item);
                if (number >= batch.last_page) break;
            }
            onLoaded({ data: [...packs.values()], total: packs.size, last_page: 1, current_page: 1 });
        }
        load().catch(() => { if (!controller.signal.aborted) setFailed(true); });
        return () => controller.abort();
    }, [pending, queryKey, attempt, onLoaded]);

    function move(next) {
        setPage(next);
        if (list.current) list.current.scrollTop = 0;
    }

    return <dialog ref={dialog} className="pack-picker" aria-labelledby="picker-title" onCancel={onClose}
        onClick={event => { if (event.target === dialog.current) onClose(); }}>
        <div className="picker-body">
            <header>
                <h2 id="picker-title">{t('اختر عبوة الدواء', 'Choose a medicine pack')}</h2>
                <button type="button" className="search-pack-reset" autoFocus aria-label={t('إغلاق', 'Close')} onClick={onClose}>×</button>
            </header>
            {failed ? <button type="button" className="search-pack-reset" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>
                {t('تعذّر التحميل، أعد المحاولة', 'Loading failed. Retry')}
            </button> : pending ? <p role="status">{t('جارٍ تحميل الأدوية…', 'Loading medicines…')}</p> : <>
                <div className="picker-filters">
                    <input type="search" dir="auto" value={text} maxLength={150}
                        aria-label={t('بحث في النتائج', 'Search within results')}
                        placeholder={t('اسم الدواء أو المادة الفعالة', 'Medicine or active ingredient')}
                        onChange={event => { setText(event.target.value); move(0); }} />
                    {['form', 'strength'].map(key => {
                        const isForm = key === 'form';
                        const label = isForm ? t('الشكل الدوائي', 'Dosage form') : t('التركيز', 'Strength');
                        return <select key={key} aria-label={label} value={isForm ? form : strength}
                            onChange={event => { (isForm ? setForm : setStrength)(event.target.value); move(0); }}>
                            <option value="">{label}</option>
                            {choices[key].map(value =>
                                <option key={value} value={value}>{value}</option>)}
                        </select>;
                    })}
                </div>
                <div className="picker-count">
                    <span role="status">{t('العبوات', 'Packs')} ({format(results.length)})</span>
                    {(text || form || strength) && <button type="button" className="search-pack-reset"
                        onClick={() => { setText(''); setStrength(''); setForm(''); move(0); }}>
                        {t('مسح الفلاتر', 'Clear filters')}
                    </button>}
                </div>
                <div className="picker-list" ref={list}>
                    {!visible.length && <p>{t('لا توجد عبوات مطابقة. جرّب تغيير الفلاتر.', 'No matching packs. Try changing the filters.')}</p>}
                    {visible.map(({ pack, name, form, strength, size, group }, index) => {
                        const details = [form, strength, size].filter(Boolean).join(' · ');
                        const selected = String(pack.id) === selectedId;
                        return <div key={pack.id}>
                            {(!index || visible[index - 1].group !== group) && <h3><bdi>{name}</bdi></h3>}
                            <button type="button" aria-pressed={selected} aria-label={name + ' · ' + details}
                                onClick={() => { onClose(); onPick(pack); }}>
                                <bdi>{details || name}</bdi><span aria-hidden="true">{selected ? '✓' : t('‹', '›')}</span>
                            </button>
                        </div>;
                    })}
                </div>
                {results.length > pageSize && <nav aria-label={t('صفحات الأدوية', 'Medicine pages')}>
                    <button type="button" disabled={!page} onClick={() => move(page - 1)}>{t('السابق', 'Previous')}</button>
                    <bdi dir="ltr">{format(page + 1)} / {format(Math.ceil(results.length / pageSize))}</bdi>
                    <button type="button" disabled={(page + 1) * pageSize >= results.length} onClick={() => move(page + 1)}>{t('التالي', 'Next')}</button>
                </nav>}
            </>}
        </div>
    </dialog>;
}
