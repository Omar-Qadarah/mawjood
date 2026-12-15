import { useEffect } from 'react';
import '../css/feedback.css';
import '../components/auth/auth.css';
import usePortalPreferences from '../hooks/usePortalPreferences.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import CustomerHome from '../components/auth/CustomerHome.jsx';

export default function HomePage(page) {
    const { language, setLanguage, theme, setTheme } = usePortalPreferences({
        defaultLanguage: page.language, defaultTheme: 'light', legacyThemeKey: 'mawjood.auth.theme',
    });
    useEffect(() => {
        document.title = 'موجود · ' + (language === 'ar' ? 'الصفحة الرئيسية' : 'Home');
    }, [language]);
    return <div className="customer-reference-home" id="home-top">
        <CustomerLayout page={{ ...page, language, theme, onLanguage: setLanguage, onTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark') }}>
            <CustomerHome language={language} theme={theme} />
        </CustomerLayout>
    </div>;
}
