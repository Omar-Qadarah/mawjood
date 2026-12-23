import AppActions from '../../pwa/AppActions';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Icon } from '../../admin/ui.jsx';
import './ownerProfile.css';

const ProfileEditor = lazy(() => import('./OwnerProfileEditor.jsx'));
const PasswordEditor = lazy(() => import('./OwnerPasswordEditor.jsx'));

export default function OwnerProfile({ language, theme, shortcut, session, onReload, onProfileSaved, onLanguage, onTheme }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [editing, setEditing] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [failedImage, setFailedImage] = useState(null);
    const usedShortcut = useRef(null);
    const user = session?.user;

    useEffect(() => {
        if (!user || !shortcut || usedShortcut.current === shortcut) return;
        usedShortcut.current = shortcut;
        if (['profile', 'password'].includes(shortcut.action)) open(shortcut.action);
    }, [shortcut, user]);

    function open(kind) {
        setFeedback(null);
        setEditing(kind);
    }

    function finish(updated) {
        if (updated) {
            onProfileSaved(updated);
            setFailedImage(null);
        }
        setEditing(null);
        setFeedback(updated ? 'profile' : 'password');
    }

    return <div className="owner-profile-page" aria-busy={!session || undefined}>
        <header className="owner-profile-heading">
            <h2 title={t('ملفي', 'My profile')}>{t('ملفي', 'My profile')}</h2>
            <div className="owner-profile-heading-actions">
                <button type="button" className="owner-profile-outline" aria-label={t('الوضع الداكن', 'Dark mode')} aria-pressed={theme === 'dark'}
                    onClick={onTheme}>{theme === 'dark' ? '☀' : '☾'}</button>
                <button type="button" className="owner-profile-outline" lang={t('en', 'ar')} onClick={onLanguage}>{t('English', 'العربية')}</button>
            </div>
        </header>

        {!session && <div className="owner-profile-loading"><Skeleton variant="booking" count={2} label={t('جارٍ تحميل الملف الشخصي…', 'Loading profile…')} /></div>}
        {session?.error && <div className="owner-profile-request-error">
            <Toast error>{t('تعذّر تحميل ملفك.', 'Could not load your profile.')}</Toast>
            <button type="button" className="owner-profile-outline" onClick={onReload}>
                {t('إعادة المحاولة', 'Try again')}
            </button>
        </div>}
        {user && <div className="owner-profile-grid">
            <section className="owner-profile-card">
                <div className="owner-profile-identity">
                    <span className="owner-profile-avatar" aria-hidden="true">
                        {user.avatar_url && failedImage !== user.avatar_url
                            ? <img src={user.avatar_url} alt="" onError={() => setFailedImage(user.avatar_url)} />
                            : user.name?.trim().slice(0, 1).toUpperCase() || '•'}
                    </span>
                    <div><small>{t('الاسم', 'Name')}</small><h3><bdi>{user.name}</bdi></h3></div>
                </div>
                <dl className="owner-profile-contact">
                    <dt>{t('البريد الإلكتروني لتسجيل الدخول', 'Sign-in email')}</dt>
                    <dd><bdi>{displayEmail(user.email)}</bdi></dd>
                </dl>
                <button type="button" className="owner-profile-outline" aria-haspopup="dialog" onClick={() => open('profile')}>
                    <Icon name="edit" size={16} />{t('تعديل الملف', 'Edit profile')}
                </button>
                <AppActions language={language} notifications />
            </section>
            <section className="owner-profile-card">
                <h3>{t('كلمة السر', 'Password')}</h3>
                <p className="owner-profile-password-mask" aria-hidden="true">••••••••</p>
                <button type="button" className="owner-profile-outline" aria-haspopup="dialog" onClick={() => open('password')}>
                    <Icon name="lock" size={16} />{t('تغيير كلمة السر', 'Change password')}
                </button>
            </section>
        </div>}
        {feedback && <Toast>
            {feedback === 'profile' ? t('تم حفظ الملف.', 'Profile saved.') : t('تم تغيير كلمة السر.', 'Password changed.')}
        </Toast>}
        {editing && user && <Suspense fallback={<p className="owner-profile-feedback" role="status">{t('جارٍ تحميل نافذة التعديل…', 'Loading editor…')}</p>}>
            {editing === 'profile'
                ? <ProfileEditor language={language} user={user} onClose={() => setEditing(null)} onSaved={finish} />
                : <PasswordEditor language={language} onClose={() => setEditing(null)} onSaved={finish} />}
        </Suspense>}
    </div>;
}
