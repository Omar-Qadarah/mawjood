import RowsPerPage from './RowsPerPage';

export function TablePagination({ meta, pageSize, onPageChange, onPageSizeChange, item, items }) {
    const { current_page: page, last_page: lastPage, total } = meta;
    const singlePage = lastPage === 1;

    function jumpToPage(event) {
        event.preventDefault();
        const destination = event.currentTarget.elements.namedItem('page').valueAsNumber;
        if (Number.isInteger(destination) && destination >= 1 && destination <= lastPage && destination !== page) {
            onPageChange(destination);
        }
    }

    return <footer className="pagination table-pagination">
        <RowsPerPage value={pageSize} onChange={onPageSizeChange} />
        <button className="button secondary small" type="button" disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}>Previous</button>
        <form className="page-jump" key={page + ':' + lastPage + ':' + total} onSubmit={jumpToPage}>
            <label>Page <input name="page" type="number" inputMode="numeric" min={1} max={lastPage} step={1}
                aria-label="Page number" defaultValue={page} disabled={singlePage} required /></label>
            <span>of {lastPage.toLocaleString()}</span>
            <button className="button secondary small" type="submit" disabled={singlePage}>Go</button>
        </form>
        <button className="button secondary small" type="button" disabled={page >= lastPage}
            onClick={() => onPageChange(page + 1)}>Next</button>
        {items && <span className="pagination-count">{total.toLocaleString()} {total === 1 ? item : items}</span>}
    </footer>;
}
