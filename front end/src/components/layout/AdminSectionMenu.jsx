import { useRef } from 'react';
import AdminIcon from './AdminIcon.jsx';
import AdminNavigation from './AdminNavigation.jsx';

export default function AdminSectionMenu({ id, language, navigation }) {
    const menu = useRef(null);
    const t = (ar, en) => language === 'ar' ? ar : en;

    return <div id={id} ref={menu} className="admin-section-menu" popover="auto" aria-label={t('القائمة الرئيسية', 'Main menu')}>
        <header><strong>{t('القائمة الرئيسية', 'Main menu')}</strong>
            <button type="button" className="admin-outline admin-icon-button" aria-label={t('إغلاق القائمة', 'Close menu')} onClick={() => menu.current.hidePopover()}>
                <AdminIcon name="close" />
            </button>
        </header>
        <AdminNavigation {...navigation} onNavigate={key => { menu.current.hidePopover(); navigation.onNavigate(key); }} />
    </div>;
}
