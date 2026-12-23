import useRowMotion from './useRowMotion';
import { useEffect, useId, useMemo, useRef } from 'react';
import { normalizeTableText } from './tableValues.js';

export { normalizeTableText };

export const ownerTableDefaults = { query: '', page: 1, size: 10, sort: '', order: 0 };
const pageSizes = [10, 20, 50, 100];

export default function OwnerTable({ language, columns, state, items, renderRow, onChange, rowsRef, resultsLabel, empty, pagination, busy }) {
    const pages = Math.max(1, pagination?.pages ?? Math.ceil(items.length / state.size));
    const page = Math.min(state.page, pages);
    const start = pagination ? 0 : (page - 1) * state.size;
    useRowMotion(rowsRef, busy ? null : items, JSON.stringify([page, state.size, state.sort, state.order, state.query, resultsLabel]), start);
    const size = state.size;
    const serverPaged = Boolean(pagination);
    const rows = useMemo(() => (serverPaged ? items : items.slice(start, start + size)).map(renderRow),
        [items, renderRow, serverPaged, start, size]);

    useEffect(() => {
        if (rowsRef.current) rowsRef.current.scrollTop = 0;
    }, [page, state.size, state.sort, state.order, state.query, rowsRef]);

    return <>
        <div className="portal-table-scroll"><div className="owner-today-columns">
            {columns.map(([column, label]) => {
                const order = state.sort === column ? state.order : 0;
                return <button key={column} type="button" data-column={column} data-order={order}
                    onClick={() => onChange({ sort: column, page: 1, order: order === 0 ? 1 : order === 1 ? -1 : 0 })}>
                    <span>{label}</span><span aria-hidden="true">{order === 0 ? '↕' : order === 1 ? '↑' : '↓'}</span>
                </button>;
            })}
        </div>
        <div className="owner-today-rows" ref={rowsRef} tabIndex={resultsLabel ? 0 : undefined}
            role={resultsLabel ? 'region' : undefined} aria-label={resultsLabel} aria-busy={busy || undefined}>
            {rows}
            {!items.length && empty}
        </div>
        </div>
        <TablePagination {...{ language, page, pages, size, onChange }} />
    </>;
}

export function TablePagination({ language, page, pages, size, onChange, disabled = false, label }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const digits = value => new Intl.NumberFormat(t('ar-JO', 'en'), { useGrouping: false }).format(value);
    const field = useRef(null);
    const pageCountId = useId();

    useEffect(() => {
        if (field.current && document.activeElement !== field.current) field.current.value = digits(page);
    }, [page, language]);

    function goTo(next) {
        if (next < 1 || next > pages) return;
        field.current.value = digits(next);
        onChange({ page: next });
    }

    return <nav className="owner-today-pagination" aria-label={label ?? t('صفحات الجدول', 'Table pages')}>
        <label>{t('الصفوف في الصفحة', 'Rows per page')}
            <select value={size} disabled={disabled} onChange={event => { field.current.value = digits(1); onChange({ size: Number(event.target.value), page: 1 }); }}>
                {pageSizes.map(size => <option key={size} value={size}>{digits(size)}</option>)}
            </select>
        </label>
        <div>
            <button type="button" disabled={disabled || page === 1} onClick={() => goTo(page - 1)}><span>{t('السابق', 'Previous')}</span></button>
            <span dir="ltr"><input ref={field} disabled={disabled} defaultValue={digits(page)} type="text" inputMode="numeric" maxLength={5}
                autoComplete="off" aria-label={t('رقم الصفحة', 'Page number')} aria-describedby={pageCountId}
                onBlur={event => { event.target.value = digits(page); }} onChange={event => {
                    const value = Number(normalizeTableText(event.target.value));
                    if (Number.isInteger(value) && value >= 1 && value <= pages && value !== page) onChange({ page: value });
                }} /><span id={pageCountId}>/ {digits(pages)}</span></span>
            <button type="button" disabled={disabled || page === pages} onClick={() => goTo(page + 1)}><span>{t('التالي', 'Next')}</span></button>
        </div>
    </nav>;
}
