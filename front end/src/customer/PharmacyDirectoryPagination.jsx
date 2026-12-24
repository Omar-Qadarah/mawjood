import { useEffect, useState } from 'react';

export default function PharmacyDirectoryPagination({ busy, number, t, current, last, size, sizes, onPage, onSize }) {
    const [input, setInput] = useState(() => number.format(current));

    useEffect(() => {
        const digits = input.replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10));
        const target = Number(digits);
        if (busy || !/^\d+$/.test(digits) || target === current || target < 1 || target > last) return;
        const timeout = setTimeout(() => onPage(target), 260);
        return () => clearTimeout(timeout);
    }, [busy, current, input, last, onPage]);

    return <nav className="directory-pagination" aria-label={t('صفحات النتائج', 'Result pages')}>
        <label><span>{t('النتائج في الصفحة', 'Results per page')}</span><span hidden>{t('لكل صفحة', 'Per page')}</span>
            <select value={size} disabled={busy} onChange={event => onSize(Number(event.target.value))}>
                {sizes.map(value => <option key={value} value={value}>{number.format(value)}</option>)}
            </select>
        </label>
        <div>
            <button type="button" className="directory-secondary" disabled={busy || current === 1}
                onClick={() => onPage(current - 1)}>{t('السابق', 'Previous')}</button>
            <input type="text" inputMode="numeric" maxLength={6} value={input} disabled={busy}
                aria-label={t('رقم الصفحة', 'Page number')} onChange={event => setInput(event.target.value)} />
            <span>/ <bdi>{number.format(last)}</bdi></span>
            <button type="button" className="directory-secondary" disabled={busy || current >= last}
                onClick={() => onPage(current + 1)}>{t('التالي', 'Next')}</button>
        </div>
    </nav>;
}
