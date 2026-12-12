export default function AuthHeader({ language, theme, onLanguage, onTheme }) {
    const ar = language === 'ar';
    return <header className="account-header">
        <a className="account-brand" href={'/?lang=' + language}
            aria-label={ar ? 'موجود، الصفحة الرئيسية' : 'Mawjood, home'}>
            <span aria-hidden="true" className="account-mark" />
            {ar ? 'موجود' : 'Mawjood'}
        </a>
        <div className="account-header-actions">
            <button type="button" lang={ar ? 'en' : 'ar'} onClick={onLanguage}>{ar ? 'English' : 'العربية'}</button>
            <button type="button" aria-pressed={theme === 'dark'} aria-label={ar ? 'الوضع الداكن' : 'Dark mode'} onClick={onTheme}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    {theme === 'dark' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" /></>
                        : <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a9 9 0 1 0 11 11Z" />}
                </svg>
            </button>
        </div>
    </header>;
}
