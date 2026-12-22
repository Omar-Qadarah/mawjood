import dismissDialog from '../../components/dismissDialog';
import Toast from '../../components/Toast.jsx';
import { displayEmail, isPlaceholderEmail } from '../../displayEmail.js';
import { useLayoutEffect, useId, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { request } from '../../services/laravel.js';

export default function AdminCustomerEditor({ language, customer, onSaved, onClose }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const dialog = useRef(null);
    const dismiss = () => dismissDialog(dialog.current, onClose);
    const form = useRef(null);
    const inFlight = useRef(false);
    const title = useId();
    const passwordHint = useId();
    const keepEmail = isPlaceholderEmail(customer?.email);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState('');
    const passwordRule = t('استخدم ١٠ محارف على الأقل، تتضمن حرفًا ورقمًا.', 'Use at least 10 characters, including a letter and a number.');

    useLayoutEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    async function save(event) {
        event.preventDefault();
        if (inFlight.current) return;

        const data = new FormData(event.currentTarget);
        const values = { name: data.get('name').trim(), email: data.get('email').trim().toLowerCase(), is_active: data.get('is_active') === '1' };
        setMessage('');
        setErrors({});
        if (!values.name) {
            const feedback = t('أدخل الاسم الكامل للعميل.', 'Enter the customer’s full name.');
            setErrors({ name: [feedback] });
            setMessage(feedback);
            form.current.elements.namedItem('name').focus();
            return;
        }

        if (keepEmail && !values.email) delete values.email;
        const body = customer ? Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== customer[key])) : values;
        if (!customer) {
            const password = data.get('password');
            if (!/\p{L}/u.test(password) || !/\p{N}/u.test(password) || [...password].length < 10 || new TextEncoder().encode(password).length > 72) {
                const feedback = t('أدخل كلمة مرور تستوفي الشروط وتجنّب كلمات المرور الطويلة جدًا.', 'Enter a password that meets the requirements and fits within 72 bytes.');
                setErrors({ password: [feedback] });
                setMessage(feedback);
                form.current.elements.namedItem('password').focus();
                return;
            }
            body.password = password;
        } else if (!Object.keys(body).length) {
            onClose();
            return;
        }

        inFlight.current = true;
        setSaving(true);
        try {
            const result = await request('/admin/customers' + (customer ? '/' + customer.id : ''), {
                method: customer ? 'PATCH' : 'POST',
                body,
            });
            onSaved(result.data, Boolean(customer));
        } catch (failure) {
            if (failure.status === 422) {
                const validation = failure.validationErrors ?? {};
                const translated = {
                    name: t('تحقّق من الاسم الكامل للعميل.', 'Check the customer’s full name.'),
                    email: validation.email?.some(error => error.includes('already been taken'))
                        ? t('هذا البريد الإلكتروني مرتبط بحساب آخر.', 'This email address belongs to another account.')
                        : t('أدخل عنوان بريد إلكتروني صالحًا.', 'Enter a valid email address.'),
                    password: passwordRule,
                    is_active: t('حدّد حالة الحساب.', 'Select the account status.'),
                };
                const fields = Object.fromEntries(Object.keys(validation).map(key => [key, [translated[key] ?? validation[key][0]]]));
                setErrors(fields);
                const first = Object.keys(fields)[0];
                setMessage(fields[first]?.[0] || t('تحقّق من البيانات المدخلة.', 'Check the submitted details.'));
                if (first) requestAnimationFrame(() => form.current?.elements.namedItem(first)?.focus?.());
            } else if (failure.status === 409 && failure.message.includes('Assign another active owner')) {
                setMessage(t('عيّن مالكًا نشطًا آخر لكل صيدلية مرتبطة قبل تعطيل هذا الحساب.',
                    'Assign another active owner to each affected pharmacy before deactivating this account.'));
            } else if (failure.status === 409 && failure.message.includes('anonymized account')) {
                setMessage(t('أصبح هذا الحساب مجهول الهوية وتعذّر تعديله.', 'This account has been anonymized and can no longer be edited.'));
            } else {
                setMessage(t('تعذّر حفظ بيانات العميل. حاول مرة أخرى.', 'Could not save the customer details. Try again.'));
            }
        } finally {
            inFlight.current = false;
            setSaving(false);
        }
    }

    function fieldError(key) {
        return errors[key] && <small className="admin-customer-validation">{errors[key][0]}</small>;
    }

    return <dialog ref={dialog} className="admin-dialog admin-customer-editor" aria-labelledby={title}
        onCancel={event => { event.preventDefault(); if (!inFlight.current) dismiss(); }}
        onClick={event => {
            if (event.currentTarget !== event.target || inFlight.current) return;
            const box = event.currentTarget.getBoundingClientRect();
            if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss();
        }}>
        <header>
            <h2 id={title}>{customer ? t('تعديل بيانات العميل', 'Edit customer details') : t('إضافة عميل', 'Add customer')}</h2>
            <button type="button" className="admin-outline admin-icon-button" aria-label={t('إغلاق النافذة', 'Close dialog')} disabled={saving} onClick={dismiss}>
                <AdminIcon name="close" />
            </button>
        </header>
        <form ref={form} onSubmit={save} aria-busy={saving || undefined}>
            <div className="admin-customer-editor-fields" inert={saving}>
                <label><span>{t('الاسم الكامل', 'Full name')}</span>
                    <input name="name" type="text" dir="auto" autoComplete="off" autoFocus required maxLength={150}
                        defaultValue={customer?.name ?? ''} aria-invalid={Boolean(errors.name)} />
                    {fieldError('name')}
                </label>
                <label><span>{t('البريد الإلكتروني', 'Email')}</span>
                    <input name="email" type="email" dir="ltr" autoComplete="off" required={!keepEmail} maxLength={190}
                        placeholder={keepEmail ? displayEmail(customer.email) : undefined}
                        defaultValue={keepEmail ? '' : customer?.email ?? ''} aria-invalid={Boolean(errors.email)} />
                    {fieldError('email')}
                </label>
                <label><span>{t('حالة الحساب', 'Account status')}</span>
                    <select name="is_active" defaultValue={customer?.is_active === false ? '0' : '1'} aria-invalid={Boolean(errors.is_active)}>
                        <option value="1">{t('نشط', 'Active')}</option>
                        <option value="0">{t('غير نشط', 'Inactive')}</option>
                    </select>
                    {fieldError('is_active')}
                </label>
                {!customer && <label><span>{t('كلمة المرور الأولية', 'Initial password')}</span>
                    <input name="password" type="password" dir="ltr" autoComplete="new-password" required minLength={10} maxLength={72}
                        aria-describedby={passwordHint} aria-invalid={Boolean(errors.password)} />
                    <small id={passwordHint} className="admin-customer-note">{passwordRule}</small>
                    {fieldError('password')}
                </label>}
            </div>
            {message && <Toast error onDismiss={() => setMessage('')}>{message}</Toast>}
            <footer className="admin-dialog-actions">
                <button type="button" className="admin-outline" disabled={saving} onClick={dismiss}>{t('إلغاء', 'Cancel')}</button>
                <button type="submit" className="admin-outline admin-customer-save" aria-busy={saving} data-error={Boolean(message)} disabled={saving}>
                    {saving ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ بيانات العميل', 'Save customer')}
                </button>
            </footer>
        </form>
    </dialog>;
}

