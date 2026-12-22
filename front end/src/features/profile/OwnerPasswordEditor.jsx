import Toast from '../../components/Toast.jsx';
import { useId, useState } from 'react';
import { updatePassword } from '../../services/profile.js';
import { useNewPassword } from '../../admin/NewPasswordFields.jsx';
import OwnerProfileDialog from './OwnerProfileDialog.jsx';

export default function OwnerPasswordEditor({ language, onClose, onSaved, owner = true }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const helpId = useId();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const { password, confirmation, setPassword, setConfirmation, matches, ready } = useNewPassword();

    async function save(event) {
        event.preventDefault();
        if (busy) return;
        const previous = new FormData(event.currentTarget).get('current_password');
        if (!matches) { setError('match'); return; }
        if (!ready || new TextEncoder().encode(password).length > 72) { setError('requirements'); return; }
        if (password === previous) { setError('different'); return; }

        setBusy(true);
        setError(null);
        try {
            await updatePassword(owner, { current_password: previous, password, password_confirmation: confirmation });
            onSaved();
        } catch (exception) {
            if ([401, 419].includes(exception.status)) setError('session');
            else setError(exception.message?.includes('current password is incorrect') ? 'current' : 'save');
        } finally { setBusy(false); }
    }

    const messages = {
        match: t('كلمتا السر الجديدتان غير متطابقتين.', 'The new passwords do not match.'),
        requirements: t('كلمة السر الجديدة لا تستوفي الشروط.', 'The new password does not meet the requirements.'),
        different: t('اختر كلمة سر مختلفة عن الحالية.', 'Choose a password different from the current one.'),
        current: t('كلمة السر الحالية غير صحيحة.', 'The current password is incorrect.'),
        session: t('انتهت الجلسة. سجّل الدخول مجددًا لإكمال التعديل.', 'Your session expired. Sign in again to complete the update.'),
        save: t('تعذّر تغيير كلمة السر. حاول مرة أخرى.', 'Could not change the password. Try again.'),
    };

    return <OwnerProfileDialog title={t('تغيير كلمة السر', 'Change password')} closeLabel={t('إغلاق', 'Close')} busy={busy} onClose={onClose} iconClose={!owner}>
        <form onSubmit={save}>
            <label className="owner-profile-field"><span>{t('كلمة السر الحالية', 'Current password')}</span>
                <input data-dialog-focus name="current_password" type="password" dir="ltr" autoComplete="current-password" required maxLength={255}
                    disabled={busy} aria-invalid={error === 'current' || undefined} onChange={() => { if (error) setError(null); }} />
            </label>
            <label className="owner-profile-field"><span>{t('كلمة السر الجديدة', 'New password')}</span>
                <input name="password" type="password" dir="ltr" autoComplete="new-password" aria-describedby={helpId} required value={password}
                    disabled={busy} onChange={event => { setPassword(event.target.value); setError(null); }} />
            </label>
            <label className="owner-profile-field"><span>{t('تأكيد كلمة السر الجديدة', 'Confirm new password')}</span>
                <input name="password_confirmation" type="password" dir="ltr" autoComplete="new-password" required value={confirmation}
                    disabled={busy} aria-invalid={error === 'match' || undefined} onChange={event => { setConfirmation(event.target.value); setError(null); }} />
            </label>
            <small id={helpId}>{t('٨ أحرف على الأقل، مع حرف كبير وصغير ورقم ورمز. الحد الأقصى ٧٢ بايت.', 'At least 8 characters with uppercase, lowercase, a number and a symbol. Maximum 72 bytes.')}</small>
            {error && <Toast error onDismiss={() => setError(null)}>{messages[error]}</Toast>}
            <button type="submit" className="owner-profile-primary owner-profile-submit" aria-busy={busy} data-error={Boolean(error)} disabled={busy}>
                {busy ? t('جارٍ تغيير كلمة السر…', 'Changing…') : t('تغيير كلمة السر', 'Change password')}
            </button>
        </form>
    </OwnerProfileDialog>;
}
