import { Favorites } from './Favorites';
import { useRef } from 'react';

const links = [
    ['/', 'الرئيسية', 'Home'],
    ['/medicine-directory', 'دليل الأدوية', 'Medicines'],
    ['/pharmacy-directory', 'دليل الصيدليات', 'Pharmacies'],
    ['/for-pharmacies', 'انضم بصيدليتك', 'For pharmacies'],
];

export default function CustomerNavigation({ language, opened, children }) {
    const indicator = useRef(null);
    function point(link) {
        const line = indicator.current;
        if (!link || link.tagName !== 'A' || !line.offsetParent) {
            line.style.opacity = '0';
            return;
        }
        const x = link.getBoundingClientRect().left - line.offsetParent.getBoundingClientRect().left;
        line.style.transform = 'translateX(' + (x + (link.offsetWidth - 22) / 2) + 'px)';
        line.style.opacity = '1';
    }
    return <nav className="reference-navigation" id="mawjood-main-nav" data-open={opened || undefined} aria-label={language === 'ar' ? 'التنقّل الرئيسي' : 'Main navigation'}>
        <ul onPointerOver={e => { if (e.target.matches('a')) point(e.target); }} onPointerLeave={() => point(null)}
            onFocus={e => point(e.target)} onBlur={() => point(null)}>
            <li className="nav-indicator" aria-hidden="true" ref={indicator} />
            <li><Favorites language={language} /></li>
            {links.map(([path, ar, en]) => <li key={path}>
            <a href={path + '?lang=' + language} aria-current={location.pathname === path ? 'page' : undefined}>{language === 'ar' ? ar : en}</a>
        </li>)}</ul>
        <div className="reference-mobile-preferences">{children}</div>
    </nav>;
}
