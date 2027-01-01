import FormDialog from '../../components/FormDialog.jsx';
import Toast from '../../components/Toast.jsx';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import ReservationDateFilter from '../../components/fields/ReservationDateFilter.jsx';
import { request } from '../../services/laravel.js';
import { catalogVisibilities, localized, medicineForm } from './medicineDisplay.js';
import { dosageForms, medicinePayload, sections, startingFields } from './medicineEditorFields.js';
import MedicineIngredientFields from './MedicineIngredientFields.jsx';
import MedicinePackagePhoto from './MedicinePackagePhoto.jsx';
import './adminMedicineEditor.css';

export default function AdminMedicineEditor({ language, item, onClose, onSaved }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [fields, setFields] = useState(() => startingFields(item));
    const sequence = useRef(item?.ingredients?.length || 1);
    const [ingredients, setIngredients] = useState(() => item?.ingredients?.length
        ? item.ingredients.map((component, key) => ({
            key, ingredient: { ...component, id: component.active_ingredient_id }, values: component,
        })) : [{ key: 0, ingredient: null, values: {} }]);
    const [photo, setPhoto] = useState({ file: null, removed: false });
    const [processing, setProcessing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [errors, setErrors] = useState({});
    const dialog = useRef(null);
    const form = useRef(null);
    const requestInFlight = useRef(false);
    const titleId = useId();
    const title = item ? t('تعديل الدواء', 'Edit medicine') : t('إضافة دواء', 'Add medicine');
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Amman' }).format(new Date());

    useLayoutEffect(() => {
        const first = Object.keys(errors)[0];
        if (!first) return;
        const section = form.current.querySelector('details:has(.admin-medicine-editor-error)');
        if (section) section.open = true;
        const field = form.current.elements.namedItem(first)
            ?? section?.querySelector('.admin-medicine-date-field:has(small) button');
        field?.focus?.();
    }, [errors]);

    function update(key, value) {
        setFields(previous => ({ ...previous, [key]: value }));
    }

    async function save(event) {
        event.preventDefault();
        if (requestInFlight.current || processing) return;
        setError('');
        setErrors({});
        const ids = ingredients.map(row => row.ingredient?.id);
        if (new Set(ids).size !== ids.length) {
            setError(t('اختر كل مادة فعالة مرة واحدة فقط.', 'Select each active ingredient only once.'));
            return;
        }
        requestInFlight.current = true;
        setSaving(true);
        try {
            const values = item?.catalog_revision ? { ...fields, catalog_revision: item.catalog_revision } : fields;
            const body = medicinePayload(values, ingredients, photo, Boolean(item));
            const result = await request('/admin/medicines' + (item ? '/' + item.id : ''), {
                method: item && !(body instanceof FormData) ? 'PATCH' : 'POST', body,
            });
            onSaved(result.data, Boolean(item), photo);
        } catch (failure) {
            const validation = failure.validationErrors ?? {};
            setErrors(validation);
            setError(failure.status === 409
                ? t('عدّل شخص آخر بيانات الدواء. حدّث الصفحة وراجع التغييرات قبل الحفظ.', 'This medicine has changed. Reload the page and review the latest details before saving.')
                : failure.status === 422
                ? t('راجع الحقول المحدّدة ثم أعد الحفظ.', failure.message)
                : t('تعذّر حفظ الدواء. حاول مرة أخرى.', 'Could not save the medicine. Try again.'));
        } finally {
            requestInFlight.current = false;
            setSaving(false);
        }
    }

    function renderField([key, ar, en, format, required]) {
        const label = t(ar, en);
        const value = fields[key];
        const actualError = errors[key]?.[0];
        const nod = { name: key, required, 'aria-invalid': Boolean(actualError), value,
            onChange: event => update(key, event.target.value) };
        const numeric = format === 'positive' || format === 'amount';
        const rtl = key.endsWith('_ar'), ltr = key.endsWith('_en') || key === 'currency' || numeric;
        if (format === 'date') {
            return <div className="admin-medicine-date-field" key={key} role="group" aria-label={label}>
                <span>{label}</span>
                <div className="admin-medicine-date-control">
                    <ReservationDateFilter language={language} from={value} to="" single anchorDate={today} singleLabel={label}
                        onChange={({ from }) => update(key, from)} />
                    <bdi>{value ? new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { dateStyle: 'medium', timeZone: 'UTC' })
                        .format(new Date(value + 'T12:00:00Z')) : t('اختر تاريخًا', 'Select date')}</bdi>
                </div>
                {actualError && <small className="admin-medicine-editor-error">{t('تحقّق من التاريخ المدخل.', actualError)}</small>}
            </div>;
        }
        return <label key={key}><span>{label}</span>
            {key === 'jfda_registration_no' ? <textarea {...nod} rows={1} dir="auto" maxLength={format} />
                : format === 'form' ? <select {...nod}>
                <option value="">{t('اختر الشكل الدوائي', 'Choose dosage form')}</option>
                {value && !dosageForms.includes(value) && <option value={value}>{medicineForm(value, language)}</option>}
                {dosageForms.map(option => <option value={option} key={option}>{option === 'other' ? t('شكل آخر', 'Other form') : medicineForm(option, language)}</option>)}
            </select> : format === 'status' ? <select {...nod}>
                {!Object.hasOwn(catalogVisibilities, value) && <option value={value}>
                    {value === 'active' ? t('مدرج', 'Listed') : t('الحالة الحالية', 'Current status')}
                </option>}
                {Object.entries(catalogVisibilities).map(([option, copy]) =>
                    <option value={option} key={option}>{localized(copy, language)}</option>)}
            </select> : <input {...nod} autoFocus={key === 'name_en'} type={numeric ? 'number' : 'text'}
                dir={rtl ? 'rtl' : ltr ? 'ltr' : 'auto'} lang={rtl ? 'ar' : key.endsWith('_en') ? 'en' : undefined}
                maxLength={typeof format === 'number' ? format : undefined}
                pattern={key === 'currency' ? '[a-zA-Z]{3}' : undefined}
                min={numeric ? format === 'amount' ? '0' : '0.001' : undefined} max={numeric ? '9999999.999' : undefined}
                step={numeric ? '0.001' : undefined} />}
            {actualError && <small className="admin-medicine-editor-error">{t(
                rtl ? 'أدخل الاسم بالأحرف العربية.' : key.endsWith('_en') ? 'أدخل الاسم بالأحرف الإنجليزية.' : 'تحقّق من قيمة هذا الحقل.',
                actualError)}</small>}
        </label>;
    }

    return <FormDialog dialog={dialog} className="admin-medicine-editor" titleId={titleId}
        title={title}
        saving={saving} inFlight={requestInFlight} onClose={onClose} t={t}>
        <form ref={form} onSubmit={save}>
            <div className="admin-medicine-editor-scroll" inert={saving}>
                {sections.map(([labels, fields, collapsible]) => {
                    const heading = localized(labels, language);
                    const grid = <div className="admin-medicine-field-grid">{fields.map(renderField)}</div>;
                    return collapsible ? <details key={labels[1]}>
                        <summary><span>{heading}</span><small>{t('اختياري', 'Optional')}</small></summary>
                        {grid}
                    </details> : <fieldset key={labels[1]}>
                        <legend>{heading}</legend>
                        {grid}
                    </fieldset>;
                })}
                <fieldset><legend>{t('المواد الفعالة والتركيزات', 'Active ingredients and strengths')}</legend>
                    {ingredients.map((row, index) => <MedicineIngredientFields key={row.key} row={row} index={index}
                        language={language} errors={errors}
                        onChange={patch => setIngredients(rows => rows.map(entry => entry.key === row.key ? { ...entry, ...patch } : entry))}
                        onRemove={ingredients.length > 1 ? () => setIngredients(rows => rows.filter(entry => entry.key !== row.key)) : undefined} />)}
                    <button type="button" className="admin-outline" onClick={() => {
                        const key = sequence.current++;
                        setIngredients(rows => [...rows, { key, ingredient: null, values: {} }]);
                    }}><AdminIcon name="plus" />{t('إضافة مادة فعالة', 'Add active ingredient')}</button>
                    {errors.ingredients && <p className="admin-medicine-editor-error">{t('راجع المواد الفعالة واستخدم وحدات تركيز مختصرة.', errors.ingredients[0])}</p>}
                </fieldset>
                <MedicinePackagePhoto language={language} current={item?.package_photo_url} photo={photo} onChange={setPhoto}
                    processing={processing} setProcessing={setProcessing} invalid={Boolean(errors.package_photo)} />
            </div>
            <footer>
                {error && <Toast error onDismiss={() => setError('')}>{error}</Toast>}
                <div className="admin-dialog-actions">
                    <button type="button" className="admin-outline" disabled={saving} onClick={onClose}>{t('إلغاء', 'Cancel')}</button>
                    <button type="submit" className="admin-outline admin-primary" aria-busy={saving} data-error={Boolean(error)} disabled={saving || processing}>
                        {saving ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ الدواء', 'Save medicine')}
                    </button>
                </div>
            </footer>
        </form>
    </FormDialog>;
}

