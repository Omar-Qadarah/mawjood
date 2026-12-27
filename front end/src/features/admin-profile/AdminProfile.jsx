import AppActions from '../../pwa/AppActions.jsx';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import { lazy, Suspense, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import '../profile/ownerProfile.css';
import './adminProfile.css';

const ProfileEditor = lazy(() => import('../profile/OwnerProfileEditor.jsx'));
const PasswordEditor = lazy(() => import('../profile/OwnerPasswordEditor.jsx'));

export default function AdminProfile({ language, header, onProfileSaved, editing, setEditing }) {
    const t = (ar, en) => language === 'ar' ? ar : en;

    const [feedback, setFeedback] = useState(null);
    const [savedUser, setSavedUser] = useState(null);
    const [failedAvatar, setFailedAvatar] = useState(null);
    const [revision, retry] = useState(0);
    const profile = useAdminResource('/auth/me', undefined, revision);
    const user = savedUser ?? profile.data?.data;

    function open(kind) {
        setFeedback(null);
        setEditing(kind);
    }

    function finish(updated) {
        if (updated) {
            setSavedUser(updated);
            onProfileSaved(updated);
        }
        setFeedback(updated ? 'profile' : 'password');
        setEditing(null);
    }

    return <main className="admin-panel admin-profile-panel" aria-labelledby="admin-page-title">
        <header className="admin-header">
            {header}
        </header>
        <div className="admin-profile-content" aria-busy={profile.loading || undefined}>
            {profile.loading && <div className="admin-profile-grid"><Skeleton variant="booking" count={2} label={t('جارٍ تحميل الملف الشخصي…', 'Loading profile…')} /></div>}
            {profile.error && <div className="admin-profile-error">
                <Toast error>{profile.error.status === 401
                    ? t('انتهت الجلسة. سجّل الدخول مجددًا.', 'Your session expired. Sign in again.')
                    : t('تعذّر تحميل الملف الشخصي.', 'Could not load your profile.')}</Toast>
                <button type="button" className="admin-outline" onClick={() => retry(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
            </div>}
            {user && <div className="admin-profile-grid">
                <section className="admin-profile-card" aria-label={t('بيانات الحساب', 'Account details')}>
                    <div className="admin-profile-identity">
                        <span className="admin-profile-avatar" aria-hidden="true">
                            {user.avatar_url && failedAvatar !== user.avatar_url
                                ? <img src={user.avatar_url} alt="" onError={() => setFailedAvatar(user.avatar_url)} />
                                : user.name?.trim().slice(0, 1).toUpperCase() || <AdminIcon name="profile" />}
                        </span>
                        <div><small>{t('الاسم', 'Name')}</small><h2><bdi>{user.name}</bdi></h2></div>
                    </div>
                    <dl className="admin-profile-email">
                        <dt>{t('البريد الإلكتروني لتسجيل الدخول', 'Sign-in email')}</dt>
                        <dd><bdi>{displayEmail(user.email)}</bdi></dd>
                    </dl>
                    <AppActions language={language} notifications />
                    <button type="button" className="admin-outline" aria-haspopup="dialog" onClick={() => open('profile')}>
                        <AdminIcon name="pencil" />{t('تعديل الملف', 'Edit profile')}
                    </button>
                </section>
                <section className="admin-profile-card">
                    <h2>{t('كلمة السر', 'Password')}</h2>
                    <p className="admin-profile-password-mask" aria-hidden="true">••••••••</p>
                    <button type="button" className="admin-outline" aria-haspopup="dialog" onClick={() => open('password')}>
                        <AdminIcon name="lock" />{t('تغيير كلمة السر', 'Change password')}
                    </button>
                </section>
            </div>}
            {!editing && feedback && <Toast>{feedback === 'profile'
                ? t('تم حفظ الملف الشخصي.', 'Profile saved.') : t('تم تغيير كلمة السر.', 'Password changed.')}</Toast>}
        </div>
        {editing && user && <Suspense fallback={<p className="admin-profile-feedback" role="status">
            {t('جارٍ فتح نافذة التعديل…', 'Opening editor…')}</p>}>
            {editing === 'profile'
                ? <ProfileEditor owner={false} user={user} language={language} onClose={() => setEditing(null)} onSaved={finish} />
                : <PasswordEditor owner={false} language={language} onClose={() => setEditing(null)} onSaved={finish} />}
        </Suspense>}
    </main>;
}

