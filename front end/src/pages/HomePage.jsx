import { useEffect } from 'react';
import '../css/feedback.css';
import '../components/auth/auth.css';
import usePortalPreferences from '../hooks/usePortalPreferences.js';
import CustomerHome from '../components/auth/CustomerHome.jsx';

export default function HomePage({ language: defaultLanguage, role, accountId, name, avatar, csrf }) {
    const { language, setLanguage, theme, setTheme } = usePortalPreferences({
        defaultLanguage, defaultTheme: 'light', legacyThemeKey: 'mawjood.auth.theme',
    });
    useEffect(() => {
        document.title = 'موجود · ' + (language === 'ar' ? 'الصفحة الرئيسية' : 'Home');
    }, [language]);
    return <CustomerHome language={language} sessionRole={role} {...{ accountId, name, avatar, csrf }} theme={theme}
        onLanguage={setLanguage} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />;
}
