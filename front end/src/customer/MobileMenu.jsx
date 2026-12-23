import AppActions from '../pwa/AppActions';
import { useEffect, useRef } from 'react';
import { dismiss } from './useDrawerSwipe';
import CustomerIcon from './CustomerIcon';
import CustomerAccountMenu from './CustomerAccountMenu';

export default function MobileMenu({ language, close, switchLanguage, switchTheme, role, csrf, logout }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    const ref = useRef(null);
    const hide = () => dismiss(ref.current);
    useEffect(() => {
        const dialog = ref.current;
        dialog.querySelector('h2').setAttribute('autofocus', '');
        dialog.showModal();
        const desktop = matchMedia('(min-width:731px)');
        desktop.addEventListener('change', close);
        return () => {
            desktop.removeEventListener('change', close);
            dialog.close();
        };
    }, [close]);

    function link(path, icon, title, hash = '') {
        return <a href={path + '?lang=' + language + hash} onClick={close}
            aria-current={location.pathname === path && location.hash === hash ? 'page' : undefined}>
            <CustomerIcon name={icon} />{title}<CustomerIcon name="chevron" />
        </a>;
    }
    return <dialog ref={ref} className="mw-drawer" aria-labelledby="mw-drawer-title"
        onClose={e => { if (!e.currentTarget.open) close(); }}
        onCancel={e => { e.preventDefault(); hide(); }}
        onClick={e => { if (e.target === ref.current) hide(); }}>
        <div>
            <h2 id="mw-drawer-title" tabIndex={-1}>{t('القائمة', 'Menu')}</h2>
            <button className="mw-dismiss" type="button" onClick={hide} aria-label={t('إغلاق', 'Close')}><CustomerIcon name="close" /></button>
            <h3>{t('استكشف', 'Explore')}</h3>
            {link('/medicine-directory', 'pill', t('دليل الأدوية', 'Medicines'))}
            {link('/pharmacy-directory', 'pharmacy', t('دليل الصيدليات', 'Pharmacies'))}
            <h3>{t('المساعدة', 'Help')}</h3>
            {link('/', 'book', t('طريقة الحجز', 'How to reserve'), '#home-how')}
            {link('/', 'help', t('الأسئلة الشائعة', 'Common questions'), '#home-pickup')}
            <div className="mw-join">{link('/for-pharmacies', 'pharmacy', t('انضم بصيدليتك', 'For pharmacies'))}</div>
            <button type="button" className="mw-extra-theme" onClick={switchTheme}>{t('تبديل المظهر', 'Toggle theme')}</button>
            <button type="button" lang={t('en', 'ar')} onClick={() => { close(); switchLanguage(); }}>{t('English', 'العربية')}</button>
            <AppActions language={language} notifications={role === 'customer' || role === 'owner'} />
            {role === 'customer' && <CustomerAccountMenu {...{ language, role, csrf, logout }} signOutOnly />}
        </div>
    </dialog>;
}
