import { useState } from 'react';
import { PageSizeField } from './MedicineSearchSidebar';
import { words } from './medicineSearchLocale.js';

export default function ResultsPagination({ current, last, loading, onPage, perPage, onPageSize }) {
    const [value, setValue] = useState(String(current));
    const [error, setError] = useState(false);

    function jump(event) {
        event.preventDefault();
        const digits = value.trim().replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10));
        const target = Number(digits);
        if (!/^\d+$/.test(digits) || !Number.isSafeInteger(target) || target < 1 || target > last) {
            setError(true);
            return;
        }
        setError(false);
        setValue(String(target));
        onPage(target);
    }

    return <nav className="reference-results-pager" aria-label={words.pagination}>
        <PageSizeField value={perPage} onChange={onPageSize} label={words.perPage} />
        <div className="reference-page-controls">
            <button type="button" disabled={loading || current <= 1} onClick={() => onPage(current - 1)}>{words.previous}</button>
        <form className="medicine-page-jump" onSubmit={jump}>
            <input type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={10}
                aria-label={words.pageNumber} aria-invalid={error}
                aria-describedby={error ? 'medicine-page-error' : 'medicine-page-count'}
                disabled={loading} value={value} onChange={event => { setValue(event.target.value); setError(false); }} />
            <span id="medicine-page-count">/ <bdi>{last}</bdi></span>
        </form>
            <button type="button" disabled={loading || current >= last} onClick={() => onPage(current + 1)}>{words.next}</button>
        </div>
        {error && <p id="medicine-page-error" className="medicine-page-error" role="alert">{words.pageRange(last)}</p>}
    </nav>;
}
