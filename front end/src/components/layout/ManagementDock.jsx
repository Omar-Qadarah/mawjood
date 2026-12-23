import ManagementHeading from '../fields/ManagementHeading';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CustomerIcon from '../../customer/CustomerIcon';
import { dismiss, useDrawerSwipe } from '../../customer/useDrawerSwipe';
import '../../customer/drawer.css';
import './management-dock.css';

const ownerLinks = [
    ['today', 'bookings', 'جدول المتابعة', 'Schedule'],
    ['stock-history', 'history', 'حركات المخزون', 'Stock movements'],
    ['my-pharmacies', 'pharmacy', 'صيدلياتي', 'My pharmacies'],
    ['owner-profile', 'account', 'ملفي', 'My profile'],
];
const adminLinks = [
    ['today', 'bookings', 'حجوزات اليوم', 'Today’s reservations'],
    ['reservations', 'bookings', 'الحجوزات', 'Reservations'],
    ['pharmacies', 'pharmacy', 'الصيدليات', 'Pharmacies'],
    ['insurance', 'book', 'شركات التأمين', 'Insurance companies'],
    ['customers', 'account', 'العملاء', 'Customers'],
    ['audit', 'history', 'سجل النشاط', 'Activity log'],
    ['profile', 'account', 'ملفي', 'My profile'],
];

export default function ManagementDock({ layer, admin, locale, activePage, navigate, search, add, signOut, shortcuts }) {
    const [root, setRoot] = useState(null);
    const [panel, setPanel] = useState(null);
    const drawer = useRef(null);
    const ar = locale === 'ar';
    const t = (a, b) => ar ? a : b;
    const page = admin ? activePage.slice(6) : activePage;
    const links = admin ? adminLinks : ownerLinks;
    useEffect(() => {
        setRoot(layer.current.closest('.owner-layout, .admin-root'));
    }, [layer]);
    useDrawerSwipe(ar, false, setPanel, drawer);
    useLayoutEffect(() => {
        if (panel) drawer.current.showModal();
    }, [panel]);

    if (!root) return null;
    const items = [
        ['dashboard', 'home', t('الرئيسية', 'Home')],
        admin ? ['requests', 'bookings', t('الموافقات', 'Approvals')] : ['reservations', 'bookings', t('الحجوزات', 'Bookings')],
        admin ? ['search', 'search', t('بحث', 'Search'), search] : ['add', 'plus', t('إضافة دواء', 'Add medicine'), add],
        admin ? ['medicines', 'pill', t('الأدوية', 'Medicines')] : ['inventory', 'box', t('المخزون', 'Inventory')],
        ['more', 'menu', t('المزيد', 'More'), () => setPanel('drawer')],
    ];
    const tools = panel ? shortcuts(run) : [];
    const more = t('المزيد', 'More');
    function run(action) {
        drawer.current.close();
        action();
    }

    return createPortal(<>
        <nav className="management-dock" aria-label={t('التنقل الرئيسي', 'Main navigation')}>
            {items.map(([key, icon, label, action]) =>
                <button key={key} type="button" data-destination={key} onClick={action ?? (() => navigate(key))}
                    aria-current={page === key || (key === 'more' && links.some(([id]) => id === page)) ? 'page' : undefined}
                    aria-haspopup={action ? 'dialog' : undefined} aria-expanded={key === 'more' ? Boolean(panel) : undefined}>
                    <span><CustomerIcon name={icon} /></span>{label}
                </button>)}
        </nav>
        {panel && <dialog className="mw-drawer management-more" ref={drawer} aria-label={more}
            onClose={() => setPanel(null)} onCancel={event => { event.preventDefault(); dismiss(drawer.current); }}
            onClick={event => { if (event.target === drawer.current) dismiss(drawer.current); }}>
            <div>
                <ManagementHeading owner={!admin} t={t} />
                <h2>{more}</h2>
                <h3>{t('الصفحات', 'Pages')}</h3>
                <div className="management-links">
                    {!admin && <button type="button" onClick={() => run(search)}><span><CustomerIcon name="search" /></span>{t('بحث', 'Search')}</button>}
                    {links.map(([id, icon, arLabel, enLabel]) =>
                        <button key={id} type="button" data-page={id} aria-current={id === page ? 'page' : undefined}
                            onClick={() => run(() => navigate(id))}>
                            <span><CustomerIcon name={icon} /></span>{t(arLabel, enLabel)}<CustomerIcon name="chevron" />
                        </button>)}
                </div>
                {tools.length > 0 && <>
                    <h3>{t('اختصارات الصفحة', 'Page shortcuts')}</h3>
                    <div className="management-links">{tools}</div>
                </>}
                {signOut && <button type="button" className="management-exit" onClick={() => run(signOut)}>
                    <CustomerIcon name="signIn" />{t('تسجيل الخروج', 'Sign out')}
                </button>}
            </div>
        </dialog>}
    </>, root);
}
