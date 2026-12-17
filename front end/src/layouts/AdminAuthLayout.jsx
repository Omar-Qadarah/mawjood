import wipeTheme from '../themeWipe.js';
import CustomerIcon from '../customer/CustomerIcon.jsx';
import './admin-auth.css';

export default function AdminAuthLayout({ language, setLanguage, theme, setTheme, children }) {
    const ar = language === 'ar';
    const dark = theme === 'dark';
    const themeLabel = dark ? (ar ? 'الوضع الفاتح' : 'Light mode') : (ar ? 'الوضع الداكن' : 'Dark mode');

    return <div className="account-shell admin-auth" data-theme={theme} lang={language} dir={ar ? 'rtl' : 'ltr'}>
        <div className="admin-auth-tools">
            <button type="button" lang={ar ? 'en' : 'ar'} onClick={() => setLanguage(ar ? 'en' : 'ar')}>
                {ar ? 'English' : 'العربية'}
            </button>
            <button type="button" aria-label={themeLabel} title={themeLabel} onClick={event => wipeTheme(event, () => setTheme(dark ? 'light' : 'dark'))}>
                <CustomerIcon name={dark ? 'sun' : 'moon'} />
            </button>
        </div>
        <div className="admin-auth-center">
            <div className="admin-auth-brand">
                <img src="/images/customer/mawjood-favicon.svg" width="42" height="42" alt="" />
                {ar ? 'موجود' : 'Mawjood'}
            </div>
            {children}
        </div>
    </div>;
}
