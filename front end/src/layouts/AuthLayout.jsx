import '../css/feedback.css';
import AuthPage from '../components/auth/AuthPage.jsx';

import CustomerLayout from './CustomerLayout.jsx';
import usePortalPreferences from '../hooks/usePortalPreferences.js';

export default function AuthLayout(page) {
    const { language, setLanguage, theme, setTheme } = usePortalPreferences({
        defaultLanguage: page.language, defaultTheme: 'light', legacyThemeKey: 'mawjood.auth.theme',
    });
    return <div className="account-shell" data-theme={theme}>
        <CustomerLayout page={{ ...page, language, theme, onLanguage: setLanguage, onTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark') }}>
            <AuthPage mode={page.mode} sessionRole={page.role} language={language} theme={theme} />
        </CustomerLayout>
    </div>;
}
