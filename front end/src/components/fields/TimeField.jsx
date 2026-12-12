import { useId, useRef, useState } from 'react';
import TimeWheel from './TimeWheel.jsx';
import './timeField.css';

const pad = value => String(value).padStart(2, '0');

function normalizeTime(text) {
    const digits = text.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
    if (!digits) return '';
    const match = digits.match(/^(\d{1,2}):(\d{1,2})$|^(\d{1,2})(\d{2})$/);
    if (!match) return null;
    const hour = Number(match[1] ?? match[3]), minute = Number(match[2] ?? match[4]);
    return hour < 24 && minute < 60
        ? pad(hour) + ':' + pad(minute) : null;
}

export default function TimeField({ language = 'en', label, value = '', onChange, required = false, allowEndOfDay = false }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const input = useRef(null);
    const dialog = useRef(null);
    const trigger = useRef(null);
    const id = useId();
    const [draft, setDraft] = useState(null);
    const [invalid, setInvalid] = useState(false);
    const [hour, setHour] = useState(0);
    const [minute, setMinute] = useState(0);
    const [open, setOpen] = useState(false);
    const displayed = allowEndOfDay && value === '24:00' ? '00:00' : value;
    const storedTime = time => allowEndOfDay && time === '00:00' ? '24:00' : time;
    const fallback = t('أدخل وقتًا صالحًا، مثل ٠٧:٣٠.', 'Enter a valid time, such as 07:30.');

    function change(text) {
        const normalized = normalizeTime(text);
        input.current.setCustomValidity(normalized === null ? fallback : '');
        setDraft(text);
        if (normalized !== null) onChange(storedTime(normalized));
        if (normalized !== null) setInvalid(false);
    }

    function show() {
        const [initialHour, initialMinute] = (normalizeTime(draft ?? displayed) || displayed || '00:00').split(':').map(Number);
        setHour(initialHour);
        setMinute(initialMinute);
        setOpen(true);
        dialog.current.showModal();
    }

    function apply() {
        setDraft(null);
        setInvalid(false);
        input.current.setCustomValidity('');
        onChange(storedTime(pad(hour) + ':' + pad(minute)));
        dialog.current.close();
    }

    return <div className="time-field" data-time-invalid={invalid || undefined}>
        <input ref={input} type="text" inputMode="numeric" dir="ltr" aria-label={label} aria-invalid={invalid || undefined}
            required={required} autoComplete="off" spellCheck={false} maxLength={10} placeholder="HH:MM" value={draft ?? displayed}
            onChange={event => change(event.target.value)}
            onBlur={() => {
                const valid = normalizeTime(draft ?? displayed) !== null;
                setInvalid(!valid);
                if (valid) setDraft(null);
            }} />
        <button ref={trigger} type="button" className="time-field-trigger" aria-haspopup="dialog" aria-expanded={open}
            aria-controls={id} aria-label={t('اختيار وقت', 'Choose time') + ' · ' + label} onClick={show}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
            </svg>
        </button>
        <dialog id={id} ref={dialog} className="time-wheel-dialog" aria-labelledby={id + '-title'}
            onCancel={event => event.stopPropagation()}
            onClose={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }); }}
            onClick={event => {
                const popup = event.currentTarget, box = popup.getBoundingClientRect();
                if (event.target === popup && (event.clientX < box.left || event.clientX > box.right ||
                    event.clientY < box.top || event.clientY > box.bottom)) popup.close();
            }}>
            <header><h3 id={id + '-title'}>{label}</h3></header>
            {open && <div className="time-wheel-columns" dir="ltr">
                <TimeWheel initialFocus label={t('الساعة', 'Hours')} max={23} value={hour} onChange={setHour} />
                <TimeWheel label={t('الدقيقة', 'Minutes')} max={59} value={minute} onChange={setMinute} />
            </div>}
            <footer>
                <button type="button" onClick={() => dialog.current.close()}>{t('إلغاء', 'Cancel')}</button>
                <button type="button" className="time-wheel-apply" onClick={apply}>{t('اعتماد الوقت', 'Apply time')}</button>
            </footer>
        </dialog>
    </div>;
}
