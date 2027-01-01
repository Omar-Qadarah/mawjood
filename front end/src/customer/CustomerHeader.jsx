import { rememberLanguage } from '../hooks/usePortalPreferences';
import wipeTheme from '../themeWipe.js';
import Skeleton from '../components/Skeleton.jsx';
import { lazy, Suspense, useCallback, useImperativeHandle, useEffect, useRef, useState } from 'react';
import CustomerAccountMenu from './CustomerAccountMenu.jsx';
import CustomerDialog from './CustomerDialog.jsx';
import CustomerIcon from './CustomerIcon.jsx';
import CustomerNavigation from './CustomerNavigation.jsx';
import './customerReference.css';
import { useDrawerSwipe } from './useDrawerSwipe';
import MobileMenu from './MobileMenu';
import './mobile-menu.css';

const Notifications = lazy(() => import('./CustomerNotifications.jsx'));
const preferenceKey = 'mawjood.portal.preferences.v1';

function AlertBell({ ref, language }) {
    const [count, setCount] = useState(0);
    const bell = useRef(null);
    const previous = useRef(null);
    useImperativeHandle(ref, () => setCount, []);
    useEffect(() => {
        const last = previous.current;
        previous.current = count;
        if (last === null || count <= last || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
        const motion = bell.current.animate(
            [0, 18, -15, 10, -6, 0].map(angle => ({ transform: 'rotate(' + angle + 'deg)' })),
            { duration: 520, easing: 'ease-out' },
        );
        return () => motion.cancel();
    }, [count]);
    return <>
        <span ref={bell} className="reference-bell-icon" aria-hidden="true" />
        {count > 0 && <span className="reference-alert-count">
            {new Intl.NumberFormat(language === 'ar' ? 'ar-JO' : 'en').format(count)}
        </span>}
    </>;
}

export default function CustomerHeader({ language, mode, role, accountId, name, initials, avatar, csrf, logout, theme: selectedTheme, onLanguage, onTheme }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    const [panel, setPanel] = useState('');
    useDrawerSwipe(ar, Boolean(panel && panel !== 'drawer'), setPanel);
    const close = useCallback(() => setPanel(''), []);
    const [signInOpen, setSignInOpen] = useState(false);
    const counter = useRef(null);
    const setCount = useCallback(value => counter.current?.(value), []);
    const [requestedAlerts, setRequestedAlerts] = useState(role === 'customer');
    const [updatedProfile, setUpdatedProfile] = useState(null);
    const [theme, setTheme] = useState(() => {
        try { return JSON.parse(localStorage.getItem(preferenceKey))?.theme === 'dark' ? 'dark' : 'light'; }
        catch { return 'light'; }
    });
    const displayedTheme = selectedTheme ?? theme;
    const header = useRef(null), opener = useRef(null);
    const [failedAvatar, setFailedAvatar] = useState(null);

    useEffect(() => { document.documentElement.dataset.customerTheme = displayedTheme; }, [displayedTheme]);
    useEffect(() => {
        const update = event => setUpdatedProfile(event.detail);
        window.addEventListener('mawjood:customer-profile-updated', update);
        return () => window.removeEventListener('mawjood:customer-profile-updated', update);
    }, []);
    useEffect(() => {
        if (!panel || panel === 'drawer') return;
        function closeOutside(event) {
            if (!header.current?.contains(event.target)
                || (panel === 'alerts' && !event.target.closest('#customer-notifications-panel,.reference-alert-trigger'))) setPanel('');
        }
        function closeOnEscape(event) {
            if (event.key === 'Escape') { setPanel(''); opener.current?.focus(); }
        }
        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('keydown', closeOnEscape);
        if (panel === 'menu') header.current?.querySelector('.reference-navigation a')?.focus({ preventScroll: true });
        return () => {
            document.removeEventListener('pointerdown', closeOutside);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [panel]);

    function remember(values) {
        try { localStorage.setItem(preferenceKey, JSON.stringify({ language, theme: displayedTheme, ...values })); }
        catch { /* Navigation still carries the selected language. */ }
    }

    function switchLanguage() {
        const next = ar ? 'en' : 'ar';
        if (onLanguage) {
            onLanguage(next);
            return;
        }
        rememberLanguage(next);
        const url = new URL(location.href);
        url.searchParams.set('lang', next);
        location.assign(url);
    }

    function switchTheme(event) {
        const next = displayedTheme === 'dark' ? 'light' : 'dark';
        wipeTheme(event, () => {
            if (onTheme) onTheme();
            else { setTheme(next); remember({ theme: next }); }
        });
    }

    function toggle(event, next) {
        opener.current = event.currentTarget;
        if (next === 'alerts') setRequestedAlerts(true);
        setPanel(previous => previous === next ? '' : next);
    }

    const displayedInitials = updatedProfile?.name
        ? updatedProfile.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
        : initials;
    const photo = updatedProfile ? updatedProfile.avatar_url : avatar;
    const preferences = <><button type="button" className="reference-language" lang={ar ? 'en' : 'ar'} onClick={switchLanguage}>{t('English', 'العربية')}</button>
        <button type="button" aria-label={t('تبديل المظهر', 'Toggle theme')} aria-pressed={displayedTheme === 'dark'}
            onClick={switchTheme}><span className="reference-theme-icon" aria-hidden="true">{displayedTheme === 'dark' ? '☼' : '☾'}</span></button></>;
    const login = mode === 'login';
    return <header ref={header} className="reference-header" lang={language} dir={ar ? 'rtl' : 'ltr'}>
        <button type="button" className="reference-menu" aria-label={t('القائمة الرئيسية', 'Main menu')}
            aria-controls={panel === 'drawer' ? undefined : 'mawjood-main-nav'} aria-expanded={panel === 'menu' || panel === 'drawer'}
            onClick={event => toggle(event, matchMedia('(max-width:730px)').matches ? 'drawer' : 'menu')}><span className="reference-menu-icon" aria-hidden="true" /></button>
        <a className="reference-brand" href={'/?lang=' + language}><span className="reference-mark" aria-hidden="true" />{t('موجود', 'Mawjood')}</a>
        <CustomerNavigation language={language} opened={panel === 'menu'}>{preferences}</CustomerNavigation>
        <div className="reference-header-actions">
            <div className="reference-header-quick">
                {mode === 'home' && !role && <a className="home-favorites-link" href={'/favorites?lang=' + language}
                    aria-label={t('المفضلة', 'Favorites')} title={t('المفضلة', 'Favorites')}>
                    <CustomerIcon name="heart" />
                </a>}
                <span id="mobile-search-history" />
                <a className="reference-search-trigger" href={'/search?lang=' + language + '#medicine-query'} aria-label={t('بحث', 'Search')}
                    onClick={event => {
                        const field = document.getElementById('medicine-query');
                        if (location.pathname !== '/search' || !field || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        setPanel('');
                        field.focus();
                        field.scrollIntoView({ block: 'nearest' });
                    }}><span className="reference-search-icon" aria-hidden="true" /></a>
                <button type="button" className="reference-alert-trigger" aria-label={t('إشعارات الحجوزات', 'Booking notifications')} aria-expanded={panel === 'alerts'}
                    aria-controls={requestedAlerts ? 'customer-notifications-panel' : undefined}
                    onClick={event => toggle(event, 'alerts')}><AlertBell key={accountId} ref={counter} language={language} /></button>
            </div>
            <div className="reference-desktop-preferences">{preferences}</div>
            {role ? <button type="button" className="reference-account reference-account-avatar" aria-label={t('الحساب', 'Account')} aria-expanded={panel === 'account'}
                onClick={event => toggle(event, 'account')}>
                <img src={photo || undefined} hidden={!photo || failedAvatar === photo} alt="" onError={() => setFailedAvatar(photo)} />
                <span hidden={Boolean(photo && failedAvatar !== photo)}>{displayedInitials || <CustomerIcon name="account" />}</span>
            </button> : <button type="button" className="reference-account reference-account-login" aria-haspopup={login ? undefined : 'dialog'}
                aria-label={login ? t('انتقل إلى نموذج الدخول', 'Go to sign-in form') : t('تسجيل الدخول', 'Sign in')}
                onClick={() => {
                    setPanel('');
                    if (login) document.getElementById('login-email')?.focus();
                    else setSignInOpen(true);
                }}>
                <CustomerIcon name="signIn" />
            </button>}
        </div>
        {panel === 'drawer' && <MobileMenu {...{ language, close, switchLanguage, switchTheme, role }} />}
        {panel === 'account' && <CustomerAccountMenu {...{ language, role, csrf, logout }} name={updatedProfile?.name ?? name} />}
        {signInOpen && <CustomerDialog title={t('تسجيل الدخول', 'Sign in')} onClose={() => setSignInOpen(false)}>
            <p>{t('سجّل الدخول لمتابعة حجوزاتك وإدارة حسابك.', 'Sign in to manage your reservations and account.')}</p>
            <div className="reference-dialog-actions">
                <button type="button" autoFocus onClick={() => setSignInOpen(false)}>{t('إلغاء', 'Cancel')}</button>
                <a href={'/login?lang=' + language}>{t('متابعة إلى تسجيل الدخول', 'Continue to sign in')}</a>
            </div>
        </CustomerDialog>}
        {requestedAlerts && <div id="customer-notifications-panel" hidden={panel !== 'alerts'}><Suspense fallback={<div className="reference-notifications"><Skeleton variant="notification" count={3} label={t('جارٍ التحميل…', 'Loading…')} /></div>}>
            <Notifications key={accountId ?? 'guest'} language={language} accountId={role === 'customer' ? accountId : null}
                open={panel === 'alerts'} onCount={setCount} onFocusTrigger={() => opener.current?.focus({ preventScroll: true })} />
        </Suspense></div>}
    </header>;
}
