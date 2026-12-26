import { pageSizePreference } from '../../components/pageSizePreference.js';
import { useState } from 'react';
import OwnerTable, { ownerTableDefaults, normalizeTableText } from '../../components/table/OwnerTable.jsx';
import { inventoryCatalog, stockMovementKind, stockMovements } from '../../data/ownerInventoryData.js';

const preference = pageSizePreference('owner.movements');

export default function StockMovements({
    language, items, scopedItem, query, pharmacyName, rowsRef, empty, onClearQuery, onShowAll, onOpenInventory, hasPharmacies,
}) {
    const [list, setList] = useState(() => ({ ...ownerTableDefaults, size: preference.read() }));
    const t = (ar, en) => language === 'ar' ? ar : en;
    const locale = t('ar-JO', 'en-GB');
    const numbers = new Intl.NumberFormat(locale, { useGrouping: false });
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman' });
    const collator = new Intl.Collator(locale, { numeric: true });
    const label = kind => kind === 'receipt' ? t('إضافة دفعة', 'Batch added') : t('تعديل الكمية', 'Quantity changed');
    const term = normalizeTableText(query);
    const movements = (scopedItem ? [scopedItem] : items).flatMap(item => {
        const medicine = item.medicine || inventoryCatalog[item.medicineId];
        const pharmacy = pharmacyName(item.pharmacyId);
        return stockMovements(item).map((movement, index) => ({
            ...movement, key: item.id + '-' + index, medicine, pharmacy,
            kind: stockMovementKind(movement), timestamp: Date.parse(movement.at),
        }));
    });
    const matches = (row, text) => !text || [row.code, row.pharmacy, ...Object.values(row.medicine.name),
        ...Object.values(row.medicine.ingredient), ...Object.values(row.medicine.pack)]
        .some(value => normalizeTableText(value).includes(text));
    const entries = movements.filter(row => matches(row, term));

    const columns = [
        ['medicine', t('الدواء', 'Medicine')],
        ['kind', t('الحركة', 'Movement')],
        ['date', t('التاريخ', 'Date')],
        ['before', t('قبل', 'Before')],
        ['after', t('بعد', 'After')],
    ];
    const sortValues = {
        medicine: row => row.medicine.name[language],
        kind: row => label(row.kind),
        date: row => row.timestamp,
        before: row => row.before,
        after: row => row.after,
    };
    entries.sort((first, second) => second.timestamp - first.timestamp);
    if (list.order) {
        const value = sortValues[list.sort];
        entries.sort((first, second) => {
            const a = value(first), b = value(second);
            return list.order * (typeof a === 'string' ? collator.compare(a, b) : a - b);
        });
    }

    // Reset the effective page when the search or medicine scope changes.
    const scopeKey = query + '\\n' + (scopedItem?.id || '') + '\\n' + items.map(item => item.id).join(',');
    const state = { ...list, query, page: list.scopeKey === scopeKey ? list.page : 1 };
    return <OwnerTable language={language} state={state} columns={columns}
        onChange={changes => {
            if (changes.size) preference.save(changes.size);
            setList(previous => ({ ...previous, scopeKey, ...changes }));
        }}
        rowsRef={rowsRef} resultsLabel={t('حركات المخزون', 'Stock movements')} items={empty ? [] : entries}
        empty={empty ?? <div className="owner-today-empty">
            <p role="status">{t('لا توجد حركات مخزون ضمن معايير العرض.', 'No stock movements in this view.')}</p>
            {query ? <button type="button" onClick={onClearQuery}>{t('مسح البحث', 'Clear search')}</button>
                : scopedItem ? <button type="button" onClick={onShowAll}>{t('عرض كل الحركات', 'Show all movements')}</button>
                    : <button type="button" onClick={onOpenInventory}>{hasPharmacies
                        ? t('فتح المخزون', 'Open inventory') : t('فتح صيدلياتي', 'Open My pharmacies')}</button>}
        </div>}
        renderRow={row => <div className="owner-movement-row" key={row.key} data-movement={row.kind}>
            <div><strong>{row.medicine.name[language]}</strong><small>{row.medicine.pack[language]} · {row.pharmacy}</small></div>
            <div>{label(row.kind)}<small><bdi>{row.code}</bdi></small></div>
            <time dateTime={new Date(row.timestamp).toISOString()}>{dates.format(row.timestamp)}</time>
            <strong data-before>{numbers.format(row.before)}</strong>
            <strong data-after>{numbers.format(row.after)}</strong>
        </div>} />;
}
