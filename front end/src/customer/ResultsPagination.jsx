import PageControls from '../components/PageControls';
import { parsePage } from './Pagination.jsx';
import { useState } from 'react';
import { PageSizeField } from './MedicineSearchSidebar';
import { words } from './medicineSearchLocale.js';

export default function ResultsPagination({ current, last, loading, onPage, perPage, onPageSize }) {
    const [value, setValue] = useState(String(current));
    const [error, setError] = useState(false);

    function jump(event) {
        event.preventDefault();
        const target = parsePage(value, last);
        if (!target) {
            setError(true);
            return;
        }
        setError(false);
        setValue(String(target));
        onPage(target);
    }

    return <nav className="reference-results-pager" aria-label={words.pagination}>
        <PageSizeField value={perPage} onChange={onPageSize} label={words.perPage} />
        <PageControls {...{ current, last, onPage }} busy={loading} className="reference-page-controls"
            previous={words.previous} next={words.next}>
            <form className="medicine-page-jump" onSubmit={jump}>
                <input type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={10}
                    aria-label={words.pageNumber} aria-invalid={error}
                    aria-describedby={error ? 'medicine-page-error' : 'medicine-page-count'}
                    disabled={loading} value={value} onChange={event => { setValue(event.target.value); setError(false); }} />
                <span id="medicine-page-count">/ <bdi>{last}</bdi></span>
            </form>
        </PageControls>
        {error && <p id="medicine-page-error" className="medicine-page-error" role="alert">{words.pageRange(last)}</p>}
    </nav>;
}
