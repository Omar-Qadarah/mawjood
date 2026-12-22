import dismissDialog from '../../components/dismissDialog';
import Toast from '../../components/Toast.jsx';
import { useLayoutEffect, useId, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { request } from '../../services/laravel.js';
import { insurerNames } from './insurerNames.js';

export default function AdminInsurerEditor({ language, insurer, onSaved, onClose }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const dialog = useRef(null);
    const dismiss = () => dismissDialog(dialog.current, onClose);
    const form = useRef(null);
    const inFlight = useRef(false);
    const title = useId();
    const names = insurerNames(insurer);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState('');

    useLayoutEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    async function save(event) {
        event.preventDefault();
        if (inFlight.current) return;

        const data = new FormData(event.currentTarget);
        const body = { name_ar: data.get('name_ar').trim(), name_en: data.get('name_en').trim(), is_active: data.get('is_active') === '1' };
        setMessage('');
        setErrors({});
        if (!body.name_ar || !body.name_en) {
            setMessage(t('أدخل اسم الشركة باللغتين.', 'Enter the company name in both languages.'));
            form.current.elements.namedItem(body.name_ar ? 'name_en' : 'name_ar').focus();
            return;
        }

        inFlight.current = true;
        setSaving(true);
        try {
            const result = await request('/admin/insurance-companies' + (insurer ? '/' + insurer.id : ''), {
                method: insurer ? 'PATCH' : 'POST',
                body,
            });
            onSaved(result.data, Boolean(insurer));
        } catch (failure) {
            const fields = failure.validationErrors ?? {};
            setErrors(fields);
            setMessage(failure.status === 422
                ? fields.name ? t('توجد شركة مسجّلة بهذا الاسم.', 'An insurance company is already registered under this name.')
                    : t('راجع الحقول المحدّدة ثم أعد الحفظ.', 'Review the highlighted fields and try again.')
                : t('تعذّر حفظ بيانات الشركة. حاول مرة أخرى.', 'Could not save the company. Try again.'));
            const first = Object.keys(fields)[0];
            if (first) requestAnimationFrame(() => form.current?.elements.namedItem(first)?.focus?.());
        } finally {
            inFlight.current = false;
            setSaving(false);
        }
    }

    function fieldError(key, localized) {
        const error = errors[key]?.[0];
        if (!error) return null;
        return <small className="admin-insurer-validation">{t(error.includes('already been taken') ? 'توجد شركة مسجّلة بهذا الاسم.' : localized, error)}</small>;
    }

    return <dialog ref={dialog} className="admin-dialog admin-insurer-editor" aria-labelledby={title}
        onCancel={event => { event.preventDefault(); if (!inFlight.current) dismiss(); }}
        onClick={event => {
            if (event.currentTarget !== event.target || inFlight.current) return;
            const box = event.currentTarget.getBoundingClientRect();
            if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss();
        }}>
        <header>
            <h2 id={title}>{insurer ? t('تعديل شركة التأمين', 'Edit insurance company') : t('إضافة شركة تأمين', 'Add insurance company')}</h2>
            <button type="button" className="admin-outline admin-icon-button" aria-label={t('إغلاق النافذة', 'Close dialog')} disabled={saving} onClick={dismiss}>
                <AdminIcon name="close" />
            </button>
        </header>
        <form ref={form} onSubmit={save} aria-busy={saving || undefined}>
            <div className="admin-insurer-fields" inert={saving}>
                <label><span>{t('الاسم بالعربية', 'Arabic name')}</span>
                    <input name="name_ar" type="text" lang="ar" dir="rtl" autoFocus required maxLength={120} defaultValue={names.name_ar} aria-invalid={Boolean(errors.name_ar)} />
                    {fieldError('name_ar', 'أدخل اسم الشركة بالأحرف العربية.')}
                </label>
                <label><span>{t('الاسم بالإنجليزية', 'English name')}</span>
                    <input name="name_en" type="text" lang="en" dir="ltr" required maxLength={120} defaultValue={names.name_en} aria-invalid={Boolean(errors.name_en)} />
                    {fieldError('name_en', 'أدخل اسم الشركة بالأحرف الإنجليزية.')}
                </label>
                <label><span>{t('الحالة', 'Status')}</span>
                    <select name="is_active" defaultValue={insurer?.is_active === false ? '0' : '1'} aria-invalid={Boolean(errors.is_active)}>
                        <option value="1">{t('نشطة', 'Active')}</option>
                        <option value="0">{t('غير نشطة', 'Inactive')}</option>
                    </select>
                    {fieldError('is_active', 'اختر حالة الشركة.')}
                </label>
            </div>
            {message && <Toast error onDismiss={() => setMessage('')}>{message}</Toast>}
            <footer className="admin-dialog-actions">
                <button type="button" className="admin-outline" disabled={saving} onClick={dismiss}>{t('إلغاء', 'Cancel')}</button>
                <button type="submit" className="admin-outline admin-insurer-save" aria-busy={saving} data-error={Boolean(message)} disabled={saving}>
                    {saving ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ الشركة', 'Save company')}
                </button>
            </footer>
        </form>
    </dialog>;
}

