import '../css/feedback.css';
import AuthPage from '../components/auth/AuthPage.jsx';

import AdminAuthLayout from './AdminAuthLayout.jsx';
import CustomerLayout from './CustomerLayout.jsx';
import usePortalPreferences from '../hooks/usePortalPreferences.js';

export default function AuthLayout(page) {
    const { language, setLanguage, theme, setTheme } = usePortalPreferences({
        defaultLanguage: page.language, defaultTheme: 'light', legacyThemeKey: 'mawjood.auth.theme',
    });
    const admin = window.location.pathname.startsWith('/admin/')
        || (page.mode === 'reset' && new URLSearchParams(window.location.search).get('flow') !== 'customer');
    if (admin) {
        return <AdminAuthLayout {...{ language, setLanguage, theme, setTheme }}>
            <AuthPage admin mode={page.mode} language={language} theme={theme} />
        </AdminAuthLayout>;
    }

    return <div className="account-shell" data-theme={theme}>
        <CustomerLayout page={{ ...page, language, theme, onLanguage: setLanguage, onTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark') }}>
            <AuthPage mode={page.mode} sessionRole={page.role} language={language} theme={theme} />
        </CustomerLayout>
    </div>;
}
