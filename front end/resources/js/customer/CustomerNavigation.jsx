const links = [
    ['/', 'الرئيسية', 'Home'],
    ['/medicine-directory', 'دليل الأدوية', 'Medicines'],
    ['/pharmacy-directory', 'دليل الصيدليات', 'Pharmacies'],
    ['/for-pharmacies', 'انضم بصيدليتك', 'For pharmacies'],
];

export default function CustomerNavigation({ language, opened, children }) {
    return <nav className="reference-navigation" id="mawjood-main-nav" data-open={opened || undefined} aria-label={language === 'ar' ? 'التنقّل الرئيسي' : 'Main navigation'}>
        <ul>{links.map(([path, ar, en]) => <li key={path}>
            <a href={path + '?lang=' + language} aria-current={location.pathname === path ? 'page' : undefined}>{language === 'ar' ? ar : en}</a>
        </li>)}</ul>
        <div className="reference-mobile-preferences">{children}</div>
    </nav>;
}
