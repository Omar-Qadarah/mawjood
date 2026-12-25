import AdminAccount, { AdminDrawerContext } from './AdminAccount';
import MobileDock from './MobileDock';
import AppActions from '../../pwa/AppActions';
import ManagementHeading from '../fields/ManagementHeading';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CustomerIcon from '../../customer/CustomerIcon';
import { dismiss, useDrawerSwipe } from '../../customer/useDrawerSwipe';
import '../../customer/drawer.css';
import './management-dock.css';

import AdminIcon from './AdminIcon';
import { adminGroups, adminLabels, ownerGroups, ownerIcons, ownerLabels } from './portalNavigation';

const adminSections = Object.entries(adminGroups).map(([id, items]) => ({ id, items }));

export default function ManagementDock({ layer, admin, locale, activePage, navigate, search, add, signOut, shortcuts }) {
    const account = useContext(AdminDrawerContext);
    const [failedAvatar, setFailedAvatar] = useState(null);
    const [root, setRoot] = useState(null);
    const [panel, setPanel] = useState(null);
    const drawer = useRef(null);
    const ar = locale === 'ar';
    const t = (a, b) => ar ? a : b;
    const page = admin ? activePage.slice(6) : activePage;
    const groups = admin ? adminSections : ownerGroups;
    const labels = (admin ? adminLabels : ownerLabels)[locale];
    const destination = id => !admin && id === 'profile' ? 'owner-profile' : id;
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
        <MobileDock className="management-dock" aria-label={t('التنقل الرئيسي', 'Main navigation')}>
            {items.map(([key, icon, label, action]) =>
                <button key={key} type="button" data-destination={key} onClick={action ?? (() => navigate(key))}
                    aria-current={page === key || (key === 'more' && !items.some(([id]) => id === page)) ? 'page' : undefined}
                    aria-haspopup={action ? 'dialog' : undefined} aria-expanded={key === 'more' ? Boolean(panel) : undefined}>
                    <span><CustomerIcon name={icon} /></span>{label}
                </button>)}
        </MobileDock>
        {panel && <dialog className="mw-drawer management-more" ref={drawer} aria-label={more}
            onClose={event => { if (event.target === event.currentTarget) setPanel(null); }}
            onCancel={event => {
                if (event.target !== event.currentTarget) return;
                event.preventDefault();
                dismiss(drawer.current);
            }}
            onClick={event => { if (event.target === drawer.current) dismiss(drawer.current); }}>
            <div>
                <ManagementHeading owner={!admin} t={t} />
                <div className="management-links">
                    <button type="button" onClick={() => run(search)}>
                        <span><CustomerIcon name="search" /></span>{t('البحث العام', 'Global search')}<CustomerIcon name="chevron" />
                    </button>
                </div>
                {groups.map(group => <section key={group.id}>
                    <h3>{labels[group.id]}</h3>
                    <div className="management-links">
                        {group.items.map(id => <button key={id} type="button" data-page={id}
                            aria-current={page === id ? 'page' : undefined} onClick={() => run(() => navigate(id))}>
                            <span>{admin ? <AdminIcon name={id} /> :
                                <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ownerIcons[id]}</svg>}</span>
                            {labels[id]}<CustomerIcon name="chevron" />
                        </button>)}
                    </div>
                </section>)}
                <div className="management-links">
                    <button type="button" data-page={destination('profile')} onClick={() => run(() => navigate(destination('profile')))}>
                        {account?.accountAvatar && failedAvatar !== account.accountAvatar
                            ? <img width="30" height="30" className="management-avatar" alt="" src={account.accountAvatar} onError={() => setFailedAvatar(account.accountAvatar)} />
                            : <span><AdminIcon name="profile" /></span>}{labels.profile}<CustomerIcon name="chevron" />
                    </button>
                </div>
                <AppActions language={locale} notifications notificationsOnly notificationIcon={active => <CustomerIcon name={active ? 'bell' : 'bellOff'} />} />
                {tools.length > 0 && <>
                    <h3>{t('اختصارات الصفحة', 'Page shortcuts')}</h3>
                    <div className="management-links">{tools}</div>
                </>}
                <AppActions language={locale} />
                {admin && account && <AdminAccount {...account} drawer />}
                {signOut && <button type="button" className="management-exit" onClick={() => run(signOut)}>
                    <CustomerIcon name="signIn" />{t('تسجيل الخروج', 'Sign out')}
                </button>}
            </div>
        </dialog>}
    </>, root);
}
