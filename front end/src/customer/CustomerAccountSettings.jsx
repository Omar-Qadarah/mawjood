import { clearClosedAccount } from './clearClosedAccount.js';
import { useState } from 'react';
import { Field, Icon, Modal, Notice } from '../admin/ui';
import { request } from '../services/laravel';

export default function CustomerAccountSettings({ arabic }) {
    const copy = arabic ? {
        change: 'تغيير كلمة المرور', current: 'كلمة المرور الحالية', next: 'كلمة المرور الجديدة',
        confirm: 'تأكيد كلمة المرور الجديدة', saved: 'تم تغيير كلمة المرور.', cancel: 'إلغاء',
        remove: 'حذف الحساب', warning: 'سيُغلق حسابك وتُزال بيانات ملفك الشخصي. تُحفظ سجلات الحجوزات.',
        removeConfirm: 'تأكيد حذف الحساب', removeHint: 'أدخل كلمة مرورك الحالية لتأكيد الحذف.',
        failed: 'تعذّر إكمال الطلب. حاول مجددًا.',
        currentError: 'كلمة المرور الحالية غير صحيحة.',
        mismatch: 'كلمتا المرور الجديدتان غير متطابقتين.',
        different: 'اختر كلمة مرور مختلفة عن الحالية.',
        tooLong: 'يجب ألا تتجاوز كلمة المرور الجديدة ٧٢ بايت.',
        connection: 'تعذّر تأكيد العملية. تحقّق من اتصالك وحالة الحساب قبل المحاولة مجددًا.',
        expired: 'انتهت الجلسة. سجّل الدخول مجددًا.',
        limited: 'محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.',
        payment: 'انتظر حتى تكتمل عملية الدفع أو الاسترداد قبل حذف الحساب.',
        active: 'أكمل حجوزاتك النشطة أو ألغِها قبل حذف حسابك.',
        invalid: 'تتطلب كلمة المرور ٨ أحرف على الأقل، وحروفًا كبيرة وصغيرة، ورقمًا، ورمزًا.',
    } : {
        change: 'Change password', current: 'Current password', next: 'New password',
        confirm: 'Confirm new password', saved: 'Password changed.', cancel: 'Cancel',
        remove: 'Delete account', warning: 'Your account will be closed and profile information removed. Reservation records are retained.',
        removeConfirm: 'Confirm account deletion', removeHint: 'Enter your current password to confirm deletion.',
        failed: 'Could not complete the request. Try again.',
        currentError: 'The current password is incorrect.',
        mismatch: 'The new passwords do not match.',
        different: 'Choose a password different from the current one.',
        tooLong: 'The new password must be no longer than 72 bytes.',
        connection: 'Could not confirm the change. Check your connection and account before retrying.',
        expired: 'Your session expired. Sign in again.',
        limited: 'Too many attempts. Wait a moment and try again.',
        payment: 'Wait for the payment or refund to finish before deleting your account.',
        active: 'Finish or cancel your active reservations before deleting your account.',
        invalid: 'Use at least eight characters with uppercase and lowercase letters, a number, and a symbol.',
    };
    const [confirming, setConfirming] = useState(false);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState(null);

    async function submit(event, deleting) {
        event.preventDefault();
        if (saving) return;

        const form = event.currentTarget;
        const body = Object.fromEntries(new FormData(form));
        if (!deleting) {
            if (body.password !== body.password_confirmation) return setFeedback({ error: true, text: copy.mismatch });
            if (body.password === body.current_password) return setFeedback({ error: true, text: copy.different });
            if (new TextEncoder().encode(body.password).length > 72) return setFeedback({ error: true, text: copy.tooLong });
        }
        setFeedback(null);
        setSaving(true);
        try {
            if (deleting) {
                await request('/customer/profile', { method: 'DELETE', body });
                clearClosedAccount(window.mawjood.settings.accountId);
                window.location.replace(arabic ? '/?lang=ar' : '/?lang=en');
            } else {
                await request('/customer/profile/password', { method: 'PATCH', body });
                form.reset();
                setFeedback({ text: copy.saved });
            }
        } catch (error) {
            let text = copy.failed;
            if (!error.status) text = copy.connection;
            else if ([401, 419].includes(error.status)) text = copy.expired;
            else if (error.status === 429) text = copy.limited;
            else if (error.validationErrors?.current_password) text = copy.currentError;
            else if (deleting && error.status === 409 && error.message.includes('payment or refund')) text = copy.payment;
            else if (deleting && error.status === 409 && error.message.includes('active reservations')) text = copy.active;
            else if (!deleting && error.validationErrors?.password) text = copy.invalid;
            setFeedback({ error: true, text });
        } finally {
            setSaving(false);
        }
    }

    function close() {
        if (saving) return;
        setFeedback(null);
        setConfirming(false);
    }

    return <div className="customer-account-settings">
        <section className="customer-profile-card">
            <h2><Icon name="lock" />{copy.change}</h2>
            {!confirming && <Notice error={feedback?.error}>{feedback?.text}</Notice>}
            <form className="customer-account-form" onSubmit={event => submit(event, false)}>
                <Field label={copy.current}><input required type="password" name="current_password" autoComplete="current-password" maxLength={255} /></Field>
                <Field label={copy.next}><input required type="password" name="password" autoComplete="new-password" minLength={8} /></Field>
                <Field label={copy.confirm}><input required type="password" name="password_confirmation" autoComplete="new-password" minLength={8} /></Field>
                <button className="button primary" disabled={saving}><Icon name="lock" />{copy.change}</button>
            </form>
        </section>
        <section className="customer-profile-card">
            <h2><Icon name="delete" />{copy.remove}</h2>
            <p>{copy.warning}</p>
            <div><button type="button" className="button secondary customer-profile-danger" disabled={saving}
                onClick={() => { setFeedback(null); setConfirming(true); }}><Icon name="delete" />{copy.remove}</button></div>
        </section>
        {confirming && <Modal title={copy.removeConfirm} onClose={close}>
            <p>{copy.removeHint}</p>
            <Notice error>{feedback?.text}</Notice>
            <form className="customer-account-form" onSubmit={event => submit(event, true)}>
                <Field label={copy.current}><input required type="password" name="current_password" autoComplete="current-password" maxLength={255} /></Field>
                <footer className="form-actions">
                    <button type="button" className="button secondary" disabled={saving} onClick={close}><Icon name="close" />{copy.cancel}</button>
                    <button className="button danger" disabled={saving}><Icon name="delete" />{copy.remove}</button>
                </footer>
            </form>
        </Modal>}
    </div>;
}
