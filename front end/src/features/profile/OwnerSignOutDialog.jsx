import Toast from '../../components/Toast.jsx';
import { useState } from 'react';
import { signOut } from '../../services/auth.js';
import { laravelSettings } from '../../services/laravel.js';
import OwnerProfileDialog from './OwnerProfileDialog.jsx';

export default function OwnerSignOutDialog({ language, onClose }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);

    async function confirm(event) {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setFailed(false);

        try {
            await signOut();
            const login = new URL(laravelSettings.loginUrl || '/login', window.location.href);
            login.searchParams.set('lang', language);
            window.location.replace(login);
        } catch {
            setFailed(true);
            setPending(false);
        }
    }

    return <OwnerProfileDialog title={t('تسجيل الخروج', 'Sign out')} closeLabel={t('إغلاق', 'Close')} busy={pending} onClose={onClose}>
        <form onSubmit={confirm}>
            <p>{t('هل تريد تسجيل الخروج؟', 'Are you sure you want to sign out?')}</p>
            {failed && <Toast error>{t('تعذّر تسجيل الخروج. حاول مرة أخرى.', 'Could not sign out. Try again.')}</Toast>}
            <div className="owner-signout-actions">
                <button type="submit" className="owner-profile-primary" aria-busy={pending} disabled={pending}>
                    {pending ? t('جارٍ تسجيل الخروج…', 'Signing out…') : t('تسجيل الخروج', 'Sign out')}
                </button>
                <button type="button" className="owner-profile-outline" data-dialog-focus disabled={pending} onClick={onClose}>{t('إلغاء', 'Cancel')}</button>
            </div>
        </form>
    </OwnerProfileDialog>;
}
