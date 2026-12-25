import Pagination from '../../customer/Pagination';
import useRowMotion from './useRowMotion';
import { useEffect, useMemo } from 'react';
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
    const number = useMemo(() => new Intl.NumberFormat(language === 'ar' ? 'ar-JO' : 'en', { useGrouping: false }), [language]);
    return <Pagination key={language + '-' + page + '-' + size} className="owner-today-pagination"
        label={label ?? t('صفحات الجدول', 'Table pages')} buttonClass="" busy={disabled}
        t={t} number={number} current={page} last={pages} size={size} sizes={pageSizes}
        onPage={next => onChange({ page: next })} onSize={next => onChange({ size: next, page: 1 })} />;
}
