import { useState } from 'react';
import TimeField from '../../components/fields/TimeField.jsx';
import { days } from './pharmacyData.js';
import { emptyRange, nextDay, rangesFor, week } from './weeklySchedule.js';

export default function WeeklyHoursEditor({ language, schedule, onChange, validation }) {
    const [weekly, setWeekly] = useState(false);
    const [choosing, setChoosing] = useState(false);
    const [selected, setSelected] = useState([]);
    const { regular, exceptions } = schedule;
    const t = (ar, en) => language === 'ar' ? ar : en;
    const name = key => t(...days[key]);
    const regularDays = week.filter(day => !exceptions[day]);
    const special = week.filter(day => exceptions[day]);
    const messages = {
        incomplete: t('أكمل وقت الفتح والإغلاق.', 'Complete both times.'),
        equal: t('الوقتان متطابقان. اختر ٢٤ ساعة للدوام الكامل.', 'Identical times. Select 24 hours for a full day.'),
        overlap: t('الفترات متداخلة. راجع أيضًا دوام اليوم السابق.', 'Hours overlap. Check the previous day too.'),
        limit: t('الحد الأقصى ١٠٠ فترة.', 'Up to 100 intervals are allowed.'),
    };
    function changeDay(day, entry) {
        const updated = { ...exceptions };
        if (entry) updated[day] = entry;
        else delete updated[day];
        onChange({ ...schedule, exceptions: updated });
    }
    function addExceptions() {
        const updated = { ...exceptions };
        for (const day of selected) updated[day] = regular;
        onChange({ ...schedule, exceptions: updated });
        setChoosing(false);
        setSelected([]);
    }
    function renderDay(day) {
        const base = !day;
        const entry = exceptions[day] ?? regular;
        const title = base ? t('الدوام المعتاد', 'Regular hours') : name(day);
        const update = changes => {
            const value = { ...entry, ...changes };
            if (base) onChange({ ...schedule, regular: value });
            else changeDay(day, value);
        };
        const { ranges, mode } = entry;
        const activeDays = base ? regularDays : [day];
        const previous = day && week[(week.indexOf(day) + 6) % 7];
        const carry = previous && rangesFor(exceptions[previous] ?? regular).find(r => r.end && r.end < r.start);
        return <section key={day || 'regular'} className="schedule-card" aria-label={title}>
            <div className="schedule-head">
                <strong>{title}</strong>
                {base ? <button type="button" role="switch" aria-checked={mode === 'all'}
                    onClick={() => update({ mode: mode === 'all' ? 'custom' : 'all' })}>{t('٢٤ ساعة', '24 hours')}<i /></button>
                    : exceptions[day] ? <button type="button" onClick={() => changeDay(day, null)}>
                        {t('استخدام الدوام المعتاد','Use regular hours')}</button> : <small>{t('الدوام المعتاد','Regular hours')}</small>}
            </div>
            {base && <>
                <small>{t('حدّد الأيام اللي إلها نفس الدوام', 'Select days with the same hours')}</small>
                <div className="schedule-days">{week.map(key =>
                    <button type="button" key={key} aria-pressed={!exceptions[key]} onClick={() => {
                        if (exceptions[key] && exceptions[key].mode !== 'closed' &&
                            !window.confirm(t('استبدال دوام ' + name(key) + ' بالدوام المعتاد؟', 'Replace ' + name(key) + ' with regular hours?'))) return;
                        changeDay(key, exceptions[key] ? null : { ...regular, mode: 'closed' });
                        setSelected(selected.filter(item => item !== key));
                    }}>{name(key)}</button>)}</div>
            </>}
            {!base && <div className="schedule-options">
                {Object.entries({ custom: t('وقت مخصّص','Custom'), all: t('٢٤ ساعة','24 hours'), closed: t('مغلق','Closed') }).map(([key,label]) =>
                    <button type="button" key={key} aria-pressed={mode === key} onClick={() => update({ mode: key })}>{label}</button>)}
            </div>}
            {mode === 'closed' && carry && <small>{t('ينتهي دوام اليوم السابق الساعة ', 'Previous shift ends at ')}<bdi>{carry.end}</bdi></small>}
            {mode === 'custom' && <>
                {ranges.map(({ start, end }, i) => {
                    const set = patch => update({ ranges: ranges.map((r,j) => j === i ? { ...r, ...patch } : r) });
                    const suffix = i ? ' ' + (i+1) : '';
                    return <div key={i} className="schedule-range">
                        <div>{!i && <small>{t('الفتح','Opens')}</small>}
                            <TimeField language={language} label={title + ' · ' + t('يفتح','Opens') + suffix} value={start} onChange={v => set({ start:v })} /></div>
                        <div>{!i && <small>{t('الإغلاق','Closes')}</small>}
                            <TimeField language={language} label={title + ' · ' + t('يغلق','Closes') + suffix} value={end} allowEndOfDay onChange={v => set({ end:v })} /></div>
                        {ranges.length > 1 && <button type="button" aria-label={t('حذف الفترة ','Remove interval ') + (i+1)}
                            onClick={() => update({ ranges:ranges.filter((_,j) => j !== i) })}>×</button>}
                        {end && end < start && <small className="schedule-night">
                            {t('الإغلاق يوم ', 'Closes on ')}{activeDays.length === 1 ? name(nextDay(activeDays[0])) : t('اليوم التالي', 'the following day')} · <bdi>{end}</bdi>
                        </small>}
                    </div>;
                })}
                <button type="button" className="schedule-add" onClick={() => update({ ranges:[...ranges, emptyRange()] })}>
                    ＋ {t('إضافة فترة','Add interval')}</button>
            </>}
        </section>;
    }
    return <fieldset className="weekly-hours">
        <legend>{t('أوقات الدوام','Opening hours')}</legend>
        <small>{t('بتوقيت عمّان','Amman time')}</small>
        <div className="schedule-options schedule-tabs">{[false,true].map(value =>
            <button key={String(value)} type="button" aria-pressed={weekly === value}
                onClick={() => { setWeekly(value); setChoosing(false); setSelected([]); }}>
                {value ? t('جدول أسبوعي','Weekly schedule') : t('دوام موحّد','Default hours')}</button>)}</div>
        {!weekly && renderDay(null)}
        {!weekly && regularDays.length > 0 && <div className="schedule-picker">
            <button type="button" aria-expanded={choosing} onClick={() => { setChoosing(!choosing); setSelected([]); }}>
                {choosing ? t('إلغاء','Cancel') : t('＋ إضافة استثناء','＋ Add exception')}</button>
            {choosing && <>
                <div className="schedule-days">{regularDays.map(day =>
                    <button type="button" key={day} aria-pressed={selected.includes(day)} onClick={() =>
                        setSelected(selected.includes(day) ? selected.filter(k => k !== day) : [...selected, day])}>{name(day)}</button>)}</div>
                <button type="button" disabled={!selected.length} onClick={addExceptions}>{t('تخصيص الأيام المحددة','Customize selected days')}</button>
            </>}
        </div>}
        <div className="schedule-grid">{(weekly ? week : special).map(renderDay)}</div>
        {validation.error && <p role="alert">{validation.day && name(validation.day) + ' · '}{messages[validation.error]}</p>}
    </fieldset>;
}
