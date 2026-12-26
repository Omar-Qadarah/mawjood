import { useState } from 'react';
import { insurerDisplayName } from '../admin-insurance/insurerNames';

const pageSize = 4;

function normalize(text) {
    return text.trim().toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[إأآ]/g, 'ا');
}

export default function InsurerPicker({ companies, value, onChange, language }) {
    const [query, setQuery] = useState('');
    const [selectedOnly, setSelectedOnly] = useState(false);
    const [page, setPage] = useState(1);
    const t = (ar, en) => language === 'ar' ? ar : en;
    const selected = new Set(value.map(Number));
    const sorted = [...companies].sort((a, b) => insurerDisplayName(a, language).localeCompare(insurerDisplayName(b, language), language, { numeric: true }));
    const chosen = sorted.filter(company => selected.has(Number(company.id)));
    const term = normalize(query);
    const matches = (selectedOnly ? chosen : sorted).filter(company => [company.name, company.name_ar, company.name_en].some(name => name && normalize(name).includes(term)));
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    const current = Math.min(page, pages);
    const start = (current - 1) * pageSize;
    const searchLabel = t('ابحث عن شركة تأمين', 'Search insurance companies');

    return <div className="insurer-picker">
        <div className="insurer-tools">
            <input type="search" aria-label={searchLabel} placeholder={searchLabel} value={query} autoComplete="off"
                onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
                onChange={event => { setQuery(event.target.value); setPage(1); }} />
            <button type="button" aria-pressed={!selectedOnly} onClick={() => { setSelectedOnly(false); setPage(1); }}>
                {t('الكل', 'All')} ({companies.length})
            </button>
            <button type="button" aria-pressed={selectedOnly} onClick={() => { setSelectedOnly(true); setPage(1); }}>
                {t('المحدّد فقط', 'Selected only')} ({chosen.length})
            </button>
        </div>
        <div className="managed-insurers">
            {matches.slice(start, start + pageSize).map(company => <label key={company.id}>
                <input type="checkbox" checked={selected.has(Number(company.id))} onChange={event => {
                    const id = Number(company.id);
                    if (selectedOnly && current > 1 && matches.length === start + 1) setPage(current - 1);
                    onChange(event.target.checked ? [...selected, id] : [...selected].filter(other => other !== id));
                }} />
                <bdi>{insurerDisplayName(company, language)}</bdi>
            </label>)}
            {!matches.length && <p role="status">{selectedOnly && !chosen.length
                ? t('لم تحدّد أي شركة بعد.', 'No companies selected yet.')
                : t('لا توجد شركات مطابقة.', 'No matching companies.')}</p>}
        </div>
        {matches.length > 0 && <nav className="insurer-pages" aria-label={t('صفحات شركات التأمين', 'Insurance company pages')}>
            <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)}>{t('السابق', 'Previous')}</button>
            <select aria-label={t('رقم الصفحة', 'Page number')} value={current} onChange={event => setPage(Number(event.target.value))}>
                {Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>
                    {t('صفحة', 'Page')} {i + 1} {t('من', 'of')} {pages}
                </option>)}
            </select>
            <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)}>{t('التالي', 'Next')}</button>
        </nav>}
    </div>;
}
