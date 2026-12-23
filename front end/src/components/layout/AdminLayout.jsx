import PortalKeys from './PortalKeys.jsx';
import { useAdminTableNavigation } from '../../api/useAdminResource.js';
import wipeTheme from '../../themeWipe.js';
import Skeleton from '../Skeleton.jsx';
import { useLocation, useNavigate } from 'react-router';
import { lazy, Suspense, useEffect, useId, useMemo, useState } from 'react';
import usePortalPreferences from '../../hooks/usePortalPreferences.js';
import AdminAccount from './AdminAccount.jsx';
import AdminIcon from './AdminIcon.jsx';
import AdminNavigation from './AdminNavigation.jsx';
import AdminSectionMenu from './AdminSectionMenu.jsx';
import OwnerFloatingToolbar from './OwnerFloatingToolbar.jsx';
import '../../styles/adminLayout.css';

const Dashboard = lazy(() => import('../../features/admin-dashboard/AdminDashboard.jsx'));
const Pharmacies = lazy(() => import('../../features/admin-pharmacies/AdminPharmacies.jsx'));
const Medicines = lazy(() => import('../../features/admin-medicines/AdminMedicines.jsx'));
const Insurance = lazy(() => import('../../features/admin-insurance/AdminInsurance.jsx'));
const Customers = lazy(() => import('../../features/admin-customers/AdminCustomers.jsx'));
const Reservations = lazy(() => import('../../features/admin-reservations/AdminReservations.jsx'));
const Activity = lazy(() => import('../../features/admin-activity/AdminActivity.jsx'));
const Profile = lazy(() => import('../../features/admin-profile/AdminProfile.jsx'));
const ReviewRequests = lazy(() => import('../../features/admin-review/ReviewRequests.jsx'));

const shortcuts = {
    addPharmacy: '.admin-pharmacy-add',
    addMedicine: '.admin-medicine-add',
    addInsurer: '.admin-insurance-add',
    addCustomer: '.admin-customer-add',
    date: '.owner-reservation-date-trigger',
    profile: '[data-profile-action="edit"]',
    password: '[data-profile-action="password"]',
};

const labels = {
    ar: {
        brand: 'موجود', panel: 'لوحة الإدارة', navigation: 'أقسام لوحة الإدارة', oversight: 'المتابعة', management: 'الإدارة', operations: 'العمليات',
        dashboard: 'لوحة المعلومات', today: 'جدول المتابعة', requests: 'طلبات المراجعة', pharmacies: 'الصيدليات', medicines: 'الأدوية', insurance: 'شركات التأمين',
        customers: 'العملاء', reservations: 'الحجوزات', audit: 'سجل النشاط', dark: 'التبديل إلى الوضع الداكن', light: 'التبديل إلى الوضع الفاتح',
        account: 'مشرف المنصة', accountMenu: 'قائمة الحساب', profile: 'ملفي', logout: 'تسجيل الخروج',
        confirmLogout: 'هل تريد تسجيل الخروج؟', cancel: 'إلغاء', logoutError: 'تعذّر تسجيل الخروج. حاول مرة أخرى.',
        pending: 'ستتاح هذه الصفحة عند اكتمال نقلها.',
    },
    en: {
        brand: 'Mawjood', panel: 'Administration', navigation: 'Administration sections', oversight: 'Oversight', management: 'Management', operations: 'Operations',
        dashboard: 'Dashboard', today: 'Schedule', requests: 'Review requests', pharmacies: 'Pharmacies', medicines: 'Medicines', insurance: 'Insurance companies',
        customers: 'Customers', reservations: 'Reservations', audit: 'Activity log', dark: 'Switch to dark mode', light: 'Switch to light mode',
        account: 'Platform administrator', accountMenu: 'Account menu', profile: 'My profile', logout: 'Sign out',
        confirmLogout: 'Do you want to sign out?', cancel: 'Cancel', logoutError: 'Could not sign out. Try again.',
        pending: 'This page will be available once it has been migrated.',
    },
};

function readLocation(search) {
    const params = new URLSearchParams(search);
    params.delete('lang');
    const { section, ...filters } = Object.fromEntries(params);
    return { section: Object.hasOwn(labels.en, section) && ['dashboard', 'today', 'requests', 'pharmacies', 'medicines', 'insurance', 'customers', 'reservations', 'audit', 'profile'].includes(section) ? section : 'dashboard', filters };
}

export default function AdminLayout({ accountName, accountAvatar, loginUrl, logoutUrl, children }) {
    const { language, setLanguage, theme, setTheme } = usePortalPreferences({
        defaultLanguage: 'ar',
        defaultTheme: 'dark',
        legacyThemeKey: 'mawjood.admin.theme',
    });
    const menuId = useId();
    const [updatedAccount, setUpdatedAccount] = useState(null);
    const go = useNavigate();
    const { pending, start } = useAdminTableNavigation();
    const { search } = useLocation();
    const { section, filters } = useMemo(() => readLocation(search), [search]);

    function navigate(next, values = {}, replace = false) {
        const url = new URL(window.location.href);
        url.search = '';
        if (next !== 'dashboard') url.searchParams.set('section', next);
        for (const [key, value] of Object.entries(values)) {
            if (value !== undefined && value !== '') url.searchParams.set(key, value);
        }
        if (url.href !== window.location.href) {
            start(next !== section && !Object.keys(values).length ? next : null);
            go(url.pathname + url.search + url.hash, { replace, preventScrollReset: next === section });
        }
        if (next !== section) window.scrollTo(0, 0);
    }
    const copy = labels[language];
    const direction = language === 'ar' ? 'rtl' : 'ltr';
    const nextLanguage = language === 'ar' ? 'en' : 'ar';
    const nextTheme = theme === 'dark' ? 'light' : 'dark';

    useEffect(() => {
        document.title = copy.brand + ' · ' + (section === 'dashboard' || section === 'today' ? copy[section] : copy.panel);
    }, [copy, section]);

    const navigation = { labels: copy, section, onNavigate: navigate };
    const account = {
        labels: copy, loginUrl, logoutUrl, language, onProfile: () => navigate('profile'),
        accountName: updatedAccount ? updatedAccount.name : accountName,
        accountAvatar: updatedAccount ? updatedAccount.avatar_url : accountAvatar,
    };

    const header = (actions, title = copy[section]) => (
        <>
            <div className="admin-title">
                <h1 id="admin-page-title" title={typeof title === 'string' ? title : undefined}>{title}</h1>
                {actions && <div className="admin-title-actions">{actions}</div>}
                <div className="admin-tools">
                    <button type="button" className="admin-outline" lang={nextLanguage} onClick={() => setLanguage(nextLanguage)}>
                        {nextLanguage === 'en' ? 'English' : 'العربية'}
                    </button>
                    <button type="button" className="admin-outline admin-icon-button" aria-label={copy[nextTheme]} onClick={event => wipeTheme(event, () => setTheme(nextTheme))}>
                        <AdminIcon name={theme === 'dark' ? 'sun' : 'moon'} />
                    </button>
                    <AdminAccount {...account} mobile />
                </div>
            </div>
        </>
    );

    function runShortcut(action) {
        const control = document.querySelector('main.admin-panel ' + shortcuts[action]);
        if (!control?.getClientRects().length) return;
        control.click();
    }

    return (
        <div className="admin-root" data-section={section} lang={language} dir={direction} data-theme={theme}>
            <PortalKeys language={language} admin navigate={navigate} page={section} />
            <div className="admin-shell">
                <aside className="admin-rail">
                    <div className="admin-brand"><span className="admin-mark" aria-hidden="true" /><strong>{copy.brand}</strong></div>
                    <AdminNavigation {...navigation} />
                    <AdminAccount {...account} />
                </aside>
                <Suspense fallback={<main className="admin-panel" aria-busy="true" aria-labelledby="admin-page-title">
                    <header className="admin-header">
                        <div className="admin-title"><h1 id="admin-page-title">{copy[section]}</h1></div>
                    </header>
                    <Skeleton variant={section === 'dashboard' ? 'chart' : 'table'} />
                </main>}>
                    {section === 'dashboard' ? (
                        <Dashboard header={header} language={language} filters={filters} navigate={navigate}
                                sidebarId={menuId} updateFilters={values => navigate('dashboard', values, true)} />
                    ) : section === 'pharmacies' ? (
                        <Pharmacies header={header()} language={language} theme={theme} filters={filters}
                                updateFilters={(values, replace) => navigate('pharmacies', values, replace)} />
                    ) : section === 'medicines' ? (
                        <Medicines pending={pending} header={header()} language={language} filters={filters}
                                updateFilters={(values, replace) => navigate('medicines', values, replace)} />
                    ) : section === 'insurance' ? (
                        <Insurance header={header()} language={language} filters={filters}
                                updateFilters={(values, replace) => navigate('insurance', values, replace)} />
                    ) : section === 'customers' ? (
                        <Customers header={header()} language={language} filters={filters}
                                updateFilters={(values, replace) => navigate('customers', values, replace)} />
                    ) : section === 'reservations' || section === 'today' ? (
                        <Reservations key={section} today={section === 'today'} header={header} language={language} filters={filters}
                                updateFilters={(values, replace) => navigate(section, values, replace)} navigate={navigate} />
                    ) : section === 'audit' ? (
                        <Activity pending={pending} header={header()} language={language} filters={filters}
                                updateFilters={(values, replace) => navigate('audit', values, replace)} navigate={navigate} />
                    ) : section === 'profile' ? (
                        <Profile header={header()} language={language} onProfileSaved={setUpdatedAccount} />
                    ) : section === 'requests' ? (
                        <ReviewRequests key={JSON.stringify(filters)} language={language} header={header()} governorate={filters.governorate}
                                onClearGovernorate={status => navigate('requests', { status }, true)}
                                initialStatus={filters.status} initialId={filters.id} />
                    ) : (
                        <main className="admin-panel" aria-labelledby="admin-page-title">
                            <header className="admin-header">{header()}</header>
                            <div className="admin-content">
                                {children ?? <p role="status">{copy.pending}</p>}
                            </div>
                        </main>
                    )}
                    {section !== 'dashboard' && <div className="admin-page-toolbar">
                        <OwnerFloatingToolbar key={section} language={language} activePage={'admin-' + section}
                            toolbarVariant="admin" onNavigate={navigate} sidebarId={menuId} onShortcut={runShortcut}
                            searchEndpoint="/admin/quick-search" onSearchSelect={item => navigate(item.section, { id: item.id })} />
                    </div>}
                </Suspense>
                <AdminSectionMenu id={menuId} language={language} navigation={navigation} />
            </div>
        </div>
    );
}
