import PageControls from '../components/PageControls';
import { parsePage } from './Pagination.jsx';
import { useState } from 'react';
import PageSizeField from '../components/fields/PageSizeField';
import { pageSizes } from './medicineQuery';
import { words } from './medicineSearchLocale.js';

export default function ResultsPagination({ number, current, last, loading, onPage, perPage, onPageSize }) {
    const [value, setValue] = useState(number.format(current));
    const [error, setError] = useState(false);

    function jump(event) {
        event.preventDefault();
        const target = parsePage(value, last);
        if (!target) {
            setError(true);
            return;
        }
        setError(false);
        setValue(number.format(target));
        onPage(target);
    }

    return <nav className="reference-results-pager" aria-label={words.pagination}>
        <PageSizeField className="medicine-page-size" sizes={pageSizes} format={number.format} value={perPage} onChange={onPageSize} label={words.perPage} />
        <PageControls {...{ current, last, onPage }} busy={loading} className="reference-page-controls"
            previous={words.previous} next={words.next}>
            <form className="medicine-page-jump" onSubmit={jump}>
                <input type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={10}
                    aria-label={words.pageNumber} aria-invalid={error}
                    aria-describedby={error ? 'medicine-page-error' : 'medicine-page-count'}
                    disabled={loading} value={value} onChange={event => { setValue(event.target.value); setError(false); }} />
                <span id="medicine-page-count">/ <bdi>{number.format(last)}</bdi></span>
            </form>
        </PageControls>
        {error && <p id="medicine-page-error" className="medicine-page-error" role="alert">{words.pageRange(last)}</p>}
    </nav>;
}
