import sidebarStyles from '../../styles/OwnerSidebar.css?raw';
import { useEffect, useId, useRef, useState } from 'react';

const DEFAULT_STORAGE_KEY = 'mawjood.owner.sidebar.groups.v1';

const groups = [
    { id: 'overview', items: ['dashboard', 'today'] },
    { id: 'operations', items: ['reservations', 'inventory', 'stock-history'] },
    { id: 'management', items: ['my-pharmacies'] },
];

const copy = {
    ar: {
        brand: 'موجود', sections: 'أقسام لوحة الصيدلية', navigation: 'لوحة الصيدلية',
        activePharmacy: 'الصيدلية النشطة', allPharmacies: 'كل صيدلياتي', account: 'حساب المالك',
        overview: 'نظرة عامة', operations: 'العمليات', management: 'إدارة الصيدليات',
        dashboard: 'لوحة المعلومات', today: 'جدول المتابعة', reservations: 'الحجوزات', inventory: 'المخزون',
        'stock-history': 'حركات المخزون', 'my-pharmacies': 'صيدلياتي',
        profile: 'ملفي', signOut: 'تسجيل الخروج', closeNavigation: 'إغلاق القائمة',
    },
    en: {
        brand: 'Mawjood', sections: 'Pharmacy sections', navigation: 'Pharmacy dashboard',
        activePharmacy: 'Active pharmacy', allPharmacies: 'All my pharmacies', account: 'Owner account',
        overview: 'Overview', operations: 'Operations', management: 'Pharmacy management',
        dashboard: 'Dashboard', today: 'Schedule', reservations: 'Reservations', inventory: 'Inventory',
        'stock-history': 'Stock movements', 'my-pharmacies': 'My pharmacies',
        profile: 'My profile', signOut: 'Sign out', closeNavigation: 'Close navigation',
    },
};

const storeIcon = <path d="M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0H3v-2Zm2 4v6h14v-6m-9 6v-4h4v4" />;

const icons = {
    dashboard: <><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>,
    today: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /><path d="M8 14h.01" /><path d="M12 14h.01" /><path d="M16 14h.01" /><path d="M8 18h.01" /><path d="M12 18h.01" /><path d="M16 18h.01" /></>,
    reservations: <><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M12 11h4" /><path d="M12 16h4" /><path d="M8 11h.01" /><path d="M8 16h.01" /></>,
    inventory: <><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><polyline points="3.29 7 12 12 20.71 7" /><path d="m7.5 4.27 9 5.15" /></>,
    'stock-history': <path d="M3 12a9 9 0 1 1 2.7 6.4M3 12V5m0 7h7m2-4v4l3 2" />,
    'my-pharmacies': <path d="M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0v-2m0 4v6h14v-6m-9 6v-4h4v4" />,
    profile: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2" /></>,
    signOut: <path d="M10 17l5-5-5-5m5 5H3m9-8h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7" />,
};

function readGroups(storageKey) {
    try {
        const saved = JSON.parse(window.localStorage.getItem(storageKey) || '{}');
        return Object.fromEntries(groups.flatMap(({ id }) =>
            typeof saved?.[id] === 'boolean' ? [[id, saved[id]]] : [],
        ));
    } catch {
        return {};
    }
}

function saveGroups(storageKey, preferences) {
    try {
        window.localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
        // The sidebar stays interactive when browser storage is unavailable.
    }
}

/**
 * Pharmacy entries use { id, name: { ar, en }, city: { ar, en } }.
 * Navigation, pharmacy selection, sign-out and the mobile trigger belong to the parent.
 */
export default function OwnerSidebar({
    language = 'ar',
    theme = 'dark',
    activePage = 'reservations',
    pharmacies = [],
    activePharmacyId = '',
    onNavigate,
    onPharmacyChange,
    onSignOut,
    accountAvatar,
    mobileOpen = false,
    onMobileClose,
    sidebarId,
    storageKey = DEFAULT_STORAGE_KEY,
}) {
    const locale = language === 'en' ? 'en' : 'ar';
    const labels = copy[locale];
    const displayedPage = activePage === 'managed-pharmacy' ? 'my-pharmacies' : activePage;
    const activeGroup = groups.find(group => group.items.includes(displayedPage))?.id;
    const selectedPharmacy = pharmacies.find(pharmacy => String(pharmacy.id) === String(activePharmacyId));
    const localize = value => value?.[locale] || value?.[locale === 'ar' ? 'en' : 'ar'] || '';
    const id = useId();
    const [preferences, setPreferences] = useState(() => readGroups(storageKey));
    const [manuallyChangedPage, setManuallyChangedPage] = useState(null);
    const [accountOpen, setAccountOpen] = useState(false);
    const [failedAvatar, setFailedAvatar] = useState(null);
    const accountButton = useRef(null);
    const accountMenu = useRef(null);

    useEffect(() => {
        setManuallyChangedPage(null);
    }, [activePage]);

    useEffect(() => {
        setPreferences(readGroups(storageKey));
    }, [storageKey]);

    useEffect(() => {
        if (!accountOpen) return;
        const positionMenu = () => {
            const anchor = accountButton.current?.getBoundingClientRect();
            const menu = accountMenu.current;
            if (!anchor || !menu?.matches(':popover-open')) return;

            const bounds = menu.getBoundingClientRect();
            const left = locale === 'ar' ? anchor.right - bounds.width : anchor.left;
            const above = anchor.top - bounds.height - 6;
            menu.style.left = Math.max(6, Math.min(left, window.innerWidth - bounds.width - 6)) + 'px';
            menu.style.top = Math.max(6, Math.min(above >= 6 ? above : anchor.bottom + 6,
                window.innerHeight - bounds.height - 6)) + 'px';
        };

        positionMenu();
        accountMenu.current?.querySelector('button')?.focus({ preventScroll: true });
        window.addEventListener('resize', positionMenu);
        window.addEventListener('scroll', positionMenu, true);
        return () => {
            window.removeEventListener('resize', positionMenu);
            window.removeEventListener('scroll', positionMenu, true);
        };
    }, [accountOpen, locale]);

    const isExpanded = group => (group === activeGroup && manuallyChangedPage !== activePage) ||
        preferences[group] !== false;

    function toggleGroup(group) {
        const next = { ...preferences, [group]: !isExpanded(group) };
        if (group === activeGroup) setManuallyChangedPage(activePage);
        setPreferences(next);
        saveGroups(storageKey, next);
    }

    function navigate(page) {
        accountMenu.current?.hidePopover();
        onNavigate?.(page);
        if (mobileOpen) onMobileClose?.();
    }

    return (
        <>
            <style>{sidebarStyles}</style>
            {mobileOpen && (
                <button
                    className="owner-sidebar-backdrop"
                    type="button"
                    aria-label={labels.closeNavigation}
                    onClick={onMobileClose}
                />
            )}
            <aside
                className="owner-sidebar"
                id={sidebarId}
                dir={locale === 'ar' ? 'rtl' : 'ltr'}
                lang={locale}
                data-theme={theme}
                data-mobile-open={mobileOpen ? 'true' : undefined}
                aria-label={labels.sections}
            >
                <div className="owner-sidebar-brand">
                    <span className="owner-sidebar-logo" aria-hidden="true" />
                    <strong>{labels.brand}</strong>
                </div>

                <label className="owner-sidebar-scope">
                    <span>{labels.activePharmacy}</span>
                    <select
                        value={selectedPharmacy ? String(selectedPharmacy.id) : ''}
                        onChange={event => onPharmacyChange?.(event.target.value)}
                    >
                        <option value="">{labels.allPharmacies}</option>
                        {pharmacies.map(pharmacy => (
                            <option key={pharmacy.id} value={String(pharmacy.id)}>{localize(pharmacy.name)}</option>
                        ))}
                    </select>
                </label>

                <nav className="owner-sidebar-nav" aria-label={labels.navigation}>
                    {groups.map(group => {
                        const heading = id + '-' + group.id;
                        const expanded = isExpanded(group.id);
                        return (
                            <section className="owner-sidebar-group" key={group.id} aria-labelledby={heading}>
                                <h3 id={heading}>
                                    <button
                                        className="owner-sidebar-group-toggle"
                                        type="button"
                                        aria-expanded={expanded}
                                        aria-controls={heading + '-items'}
                                        onClick={() => toggleGroup(group.id)}
                                    >
                                        <span>{labels[group.id]}</span>
                                        <span className="owner-sidebar-chevron" aria-hidden="true" />
                                    </button>
                                </h3>
                                <div className="owner-sidebar-items" id={heading + '-items'} hidden={!expanded}>
                                    {group.items.map(page => (
                                        <button
                                            key={page}
                                            type="button"
                                            aria-current={page === displayedPage ? 'page' : undefined}
                                            onClick={() => navigate(page)}
                                        >
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={page === 'my-pharmacies' ? 1.8 : 2}
                                                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                {icons[page]}
                                            </svg>
                                            <span>{labels[page]}</span>
                                        </button>
                                    ))}
                                </div>
                            </section>
                        );
                    })}
                </nav>

                <button
                    className="owner-sidebar-account"
                    type="button"
                    ref={accountButton}
                    aria-expanded={accountOpen}
                    aria-controls={id + '-account'}
                    popoverTarget={id + '-account'}
                >
                    {accountAvatar && accountAvatar !== failedAvatar
                        ? <img className="owner-sidebar-avatar" src={accountAvatar} alt="" onError={() => setFailedAvatar(accountAvatar)} />
                        : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{storeIcon}</svg>}
                    <span>
                        <strong>{selectedPharmacy ? localize(selectedPharmacy.name) : labels.allPharmacies}</strong>
                        <small>{selectedPharmacy ? localize(selectedPharmacy.city) || labels.account : labels.account}</small>
                    </span>
                </button>
                <div
                    className="owner-sidebar-account-menu"
                    id={id + '-account'}
                    ref={accountMenu}
                    popover="auto"
                    onToggle={event => setAccountOpen(event.nativeEvent.newState === 'open')}
                    aria-label={labels.account}
                >
                    <button type="button" onClick={() => navigate('owner-profile')}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons.profile}</svg>
                        {labels.profile}
                    </button>
                    <button type="button" onClick={() => {
                        accountMenu.current?.hidePopover();
                        if (mobileOpen) onMobileClose?.();
                        else accountButton.current?.focus({ preventScroll: true });
                        onSignOut?.();
                    }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons.signOut}</svg>
                        {labels.signOut}
                    </button>
                </div>
            </aside>
        </>
    );
}
