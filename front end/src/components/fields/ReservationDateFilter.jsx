import dismissDialog from '../dismissDialog';
import { useEffect, useId, useRef, useState } from 'react';
import { demoDate } from '../../data/ownerReservationData.js';

export default function ReservationDateFilter({ language, from, to, onChange, openRequest, single = false, singleLabel, anchorDate = demoDate, onDismiss, maxDays }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const locale = t('ar-JO', 'en-GB');
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Asia/Amman' });
    const format = key => date.format(new Date(key + 'T12:00:00Z'));
    const dialogId = useId();
    const titleId = dialogId + "-title";
    const button = useRef(null), dialog = useRef(null);
    const dismiss = () => dismissDialog(dialog.current, () => dialog.current?.close());
    const [open, setOpen] = useState(false);
    const [field, setField] = useState('from');
    const [month, setMonth] = useState(null);

    function show() {
        if (dialog.current.open) return;
        const seed = new Date((from || to || anchorDate) + 'T12:00:00Z');
        setMonth(new Date(Date.UTC(seed.getUTCFullYear(), seed.getUTCMonth(), 1)));
        setField('from');
        setOpen(true);
    }

    useEffect(() => {
        if (openRequest) show();
    }, [openRequest]);

    useEffect(() => {
        if (!open) return;
        const popup = dialog.current;
        popup.showModal();
        function position() {
            if (!button.current || !popup.isConnected) return;
            const anchor = button.current.getBoundingClientRect();
            const viewport = window.visualViewport;
            const top = (viewport?.offsetTop || 0) + 8;
            const bottom = (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight) - 8;
            popup.style.maxHeight = Math.max(60, bottom - top) + 'px';
            const { width, height } = popup.getBoundingClientRect();
            const left = language === 'ar' ? anchor.right - width : anchor.left;
            const y = anchor.bottom + 6 + height <= bottom ? anchor.bottom + 6 : anchor.top - height - 6;
            popup.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, left)) + 'px';
            popup.style.top = Math.max(top, Math.min(y, bottom - height)) + 'px';
        }
        position();
        popup.querySelector('button[data-field=from]')?.focus({ preventScroll: true });
        const resize = new ResizeObserver(position);
        resize.observe(popup);
        window.addEventListener('resize', position);
        window.visualViewport?.addEventListener('resize', position);
        return () => {
            resize.disconnect();
            window.removeEventListener('resize', position);
            window.visualViewport?.removeEventListener('resize', position);
            if (popup.open) popup.close();
        };
    }, [open, language]);

    function choose(key) {
        if (single) {
            onChange({ from: key, to: '' });
            dialog.current.close();
            return;
        }
        const range = { from, to, [field]: key };
        if (range.from && range.to && range.from > range.to) range[field === 'from' ? 'to' : 'from'] = key;
        onChange(range);
        if (field === 'from') setField('to');
    }

    const summary = [from, to].filter(Boolean).map(format).join(' – ');
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
    const first = language === 'ar' ? 6 : 1;
    const offset = month ? (month.getUTCDay() - first + 7) % 7 : 0;
    const last = month ? new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate() : 0;

    return <>
        <button ref={button} type="button" className="owner-reservation-date-trigger" data-filtered={Boolean(summary)}
            aria-label={(single ? singleLabel || t('اختيار تاريخ الصلاحية', 'Choose expiry date') : t('تصفية حسب التاريخ', 'Date filter')) + (summary ? ' · ' + summary : '')}
            title={summary || t('تصفية حسب التاريخ', 'Date filter')} aria-haspopup="dialog" aria-controls={dialogId} aria-expanded={open} onClick={show}>
            <span aria-hidden="true" />
        </button>
        <dialog id={dialogId} ref={dialog} className="owner-reservation-date" aria-labelledby={titleId}
            onCancel={event => { event.preventDefault(); dismiss(); }}
            onClose={() => { onDismiss?.(); setOpen(false); button.current?.focus({ preventScroll: true }); }}
            onClick={event => {
                const popup = event.currentTarget, box = popup.getBoundingClientRect();
                if (event.target === popup && (event.clientX < box.left || event.clientX > box.right ||
                    event.clientY < box.top || event.clientY > box.bottom)) dismiss();
            }}>
            <header><h2 id={titleId}>{single ? singleLabel || t('تاريخ الصلاحية', 'Expiry date') : t('الفترة الزمنية', 'Date range')}</h2>
                <button type="button" aria-label={t('إغلاق', 'Close')} onClick={dismiss}>×</button>
            </header>
            {!single && <div className="owner-reservation-date-fields">
                {['from', 'to'].map(key => <button key={key} type="button" data-field={key} aria-pressed={field === key} onClick={() => setField(key)}>
                    <span>{key === 'from' ? t('من تاريخ', 'From date') : t('إلى تاريخ', 'To date')}</span>
                    <strong>{(key === 'from' ? from : to) ? format(key === 'from' ? from : to) : t('اختر تاريخًا', 'Select date')}</strong>
                </button>)}
            </div>}
            {month && <>
                <div className="owner-reservation-calendar-nav">
                    <button type="button" aria-label={t('الشهر السابق', 'Previous month')} onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1)))}><span>‹</span></button>
                    <strong aria-live="polite">{new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(month)}</strong>
                    <button type="button" aria-label={t('الشهر التالي', 'Next month')} onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1)))}><span>›</span></button>
                </div>
                <div className="owner-reservation-calendar">
                    {Array.from({length: 7}, (_, index) => <span aria-hidden="true" key={'week-' + index}>{weekday.format(Date.UTC(2026, 0, 4 + first + index))}</span>)}
                    {Array.from({length: 42}, (_, index) => {
                        const day = index - offset + 1;
                        if (day < 1 || day > last) return <span aria-hidden="true" key={index} />;
                        const key = month.toISOString().slice(0, 7) + '-' + String(day).padStart(2, '0');
                        return <button key={key} type="button" data-date={key} aria-label={format(key)} aria-pressed={key === from || key === to}
                            data-in-range={Boolean(from && to && key >= from && key <= to)} onClick={() => choose(key)}>
                            {new Intl.NumberFormat(locale).format(day)}
                        </button>;
                    })}
                </div>
            </>}
            {maxDays && Date.parse(to) - Date.parse(from) >= maxDays * 86400000 &&
                <p role="alert">{t('اختر فترة لا تتجاوز ٣٦٦ يومًا.', 'Choose up to 366 days.')}</p>}
            {(from || to) && <button className="owner-reservation-clear-dates" type="button" onClick={() => { setField('from'); onChange({ from: '', to: '' }); }}>
                {single ? t('مسح التاريخ', 'Clear date') : t('مسح التواريخ', 'Clear dates')}
            </button>}
        </dialog>
    </>;
}
