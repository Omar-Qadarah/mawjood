import AppActions from '../pwa/AppActions';
import { clearRecent, pharmacyKey } from './recentSearches.js';

export default function CustomerAccountMenu({ language, role, name, csrf, logout, signOutOnly }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const links = role === 'admin' ? [['/admin', 'لوحة المعلومات', 'Administration']]
        : role === 'owner' ? [['/owner', 'لوحة الصيدلية', 'Pharmacy dashboard']]
            : [['/my-reservations', 'حجوزاتي', 'My reservations', '▦'], ['/favorites', 'المفضلة', 'Favorites', '♡'], ['/my-profile?section=settings', 'الإعدادات', 'Settings', '⚙']];
    return <nav className={signOutOnly ? 'mw-exit' : 'reference-account-menu'} aria-label={t('الحساب', 'Account')}>
        {name && <p dir="auto">{name}</p>}
        {!signOutOnly && links.map(([path, ar, en, icon]) => <a key={path} href={path + (path.includes('?') ? '&' : '?') + 'lang=' + language}>
            {icon && <span className="reference-account-icon" aria-hidden="true">{icon}</span>}{t(ar, en)}
        </a>)}
        {!signOutOnly && role !== 'admin' && <AppActions language={language} notifications />}
        <form method="post" action={logout || '/logout'} onSubmit={event => { clearRecent(); clearRecent(pharmacyKey);
                try { sessionStorage.removeItem('mawjood.viewed.' + window.mawjood.settings.accountId); } catch { /* Optional storage */ }
                event.currentTarget.dataset.signingOut = 'true'; }}>
            <input type="hidden" name="_token" value={csrf} />
            <button type="submit"><span className="reference-account-icon reference-login-icon" aria-hidden="true">⇥</span>{t('تسجيل الخروج', 'Sign out')}</button>
        </form>
    </nav>;
}
