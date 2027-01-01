import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useEffect, useId, useMemo, useState } from 'react';
import SmartMedicineButton from '../../customer/SmartMedicineButton.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { medicineName } from './medicineDisplay.js';
import { componentFields } from './medicineEditorFields.js';

export default function MedicineIngredientFields({ language, row, index, onChange, onRemove, errors }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const searchId = useId();
    const [search, setSearch] = useState('');
    const [term, setTerm] = useState('');
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        const timer = setTimeout(() => setTerm(search.trim()), 220);
        return () => clearTimeout(timer);
    }, [search]);
    const query = useMemo(() => ({ search: term || undefined, per_page: 20 }), [term]);
    const result = useAdminResource('/admin/active-ingredients', query, retry);
    const matches = result.data?.data ?? [];
    const options = row.ingredient && !matches.some(item => item.id === row.ingredient.id) ? [row.ingredient, ...matches] : matches;
    const errorField = (key) => {
        const message = errors[`ingredients.${index}.${key}`]?.[0];
        return message && <small className="admin-medicine-editor-error">{t('تحقّق من قيمة هذا الحقل.', message)}</small>;
    };

    return <div className="admin-medicine-component">
        <div className="admin-medicine-field-grid">
            <div className="smart-medicine-stacked">
                <label htmlFor={searchId}>{t('البحث عن مادة فعالة', 'Find an active ingredient')}</label>
                <div className="smart-medicine-query smart-medicine-inline">
                    <input id={searchId} type="search" value={search} maxLength={150} onChange={event => setSearch(event.target.value)}
                        onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
                    <SmartMedicineButton language={language} value={search} onResult={setSearch} />
                </div>
            </div>
            <label><span>{t('المادة الفعالة', 'Active ingredient')}</span>
                <select name={`ingredients.${index}.active_ingredient_id`} required value={row.ingredient?.id ?? ''}
                    aria-invalid={Boolean(errors[`ingredients.${index}.active_ingredient_id`])}
                    onChange={event => onChange({ ingredient: options.find(item => String(item.id) === event.target.value) ?? null })}>
                    <option value="">{t('اختر مادة فعالة', 'Choose an ingredient')}</option>
                    {options.map(item => <option key={item.id} value={item.id}>{medicineName(item, language)}</option>)}
                </select>
                {errorField('active_ingredient_id')}
            </label>
            {componentFields.map(([key, ar, en, numeric, required]) => {
                const paired = key === 'per_unit' ? row.values.per_value : key === 'per_value' ? row.values.per_unit : '';
                return <label key={key}><span>{t(ar, en)}</span>
                    <input name={`ingredients.${index}.${key}`} dir="auto" type={numeric ? 'number' : 'text'}
                        min={numeric ? '0.0001' : undefined} max={numeric ? '99999999.9999' : undefined}
                        step={numeric ? '0.0001' : undefined} maxLength={numeric ? undefined : 10}
                        required={required || Boolean(paired)} value={row.values[key] ?? ''}
                        aria-invalid={Boolean(errors[`ingredients.${index}.${key}`])}
                        onChange={event => onChange({ values: { ...row.values, [key]: event.target.value } })} />
                    {errorField(key)}
                </label>;
            })}
        </div>
        {result.loading && <Skeleton variant="compact" label={t('جارٍ تحميل المواد الفعالة…', 'Loading active ingredients…')} />}
        {result.error && <p><Toast error>{t('تعذّر تحميل المواد الفعالة.', 'Could not load active ingredients.')}</Toast> <button type="button"
            className="admin-outline" onClick={() => setRetry(n => n + 1)}>{t('إعادة المحاولة', 'Try again')}</button></p>}
        {!result.loading && !result.error && term && !matches.length && <p role="status">{t('لا توجد مواد فعالة مطابقة.', 'No active ingredients match.')}</p>}
        {onRemove && <button type="button" className="admin-outline" onClick={onRemove}><AdminIcon name="close" />
            {t('إزالة المادة', 'Remove ingredient')}</button>}
    </div>;
}

