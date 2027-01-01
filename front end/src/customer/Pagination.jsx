import PageSizeField from '../components/fields/PageSizeField';
import PageControls from '../components/PageControls';
import { useEffect, useState } from 'react';

export function parsePage(value, last) {
    const input = value.trim();
    const digits = input.replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10));
    const page = Number(digits);
    return /^\d+$/.test(digits) && Number.isSafeInteger(page) && page >= 1 && page <= last ? page : null;
}

export default function Pagination({ label, sizeLabel, simple = false, className = '', buttonClass = 'directory-secondary', busy, number, t, current, last, size, sizes, onPage, onSize }) {
    const [input, setInput] = useState(() => number.format(current));

    useEffect(() => {
        const target = parsePage(input, last);
        if (simple || busy || !target || target === current || input !== input.trim()) return;
        const timeout = setTimeout(() => onPage(target), 260);
        return () => clearTimeout(timeout);
    }, [simple, busy, current, input, last, onPage]);

    const Container = simple ? 'div' : 'nav';
    return <Container className={className ? "directory-pagination " + className : "directory-pagination"} aria-label={simple ? undefined : label ?? t('صفحات النتائج', 'Result pages')}>
        <PageSizeField label={sizeLabel ?? <><span>{t('النتائج في الصفحة', 'Results per page')}</span><span hidden>{t('لكل صفحة', 'Per page')}</span></>}
            value={size} disabled={!simple && busy} sizes={sizes} format={number.format} onChange={onSize} />
        <PageControls {...{ current, last, busy, onPage, buttonClass }}
            previous={<span>{t('السابق', 'Previous')}</span>} next={<span>{t('التالي', 'Next')}</span>}>
            {simple ? <span>{number.format(current)} / {number.format(last)}</span> : <>
                <input type="text" inputMode="numeric" maxLength={6} value={input} disabled={busy}
                    aria-label={t('رقم الصفحة', 'Page number')} onChange={event => setInput(event.target.value)} />
                <span>/ <bdi>{number.format(last)}</bdi></span>
            </>}
        </PageControls>
    </Container>;
}
