import AdminIcon from './layout/AdminIcon.jsx';

export default function DetailPanelHeader({ children, expanded, onExpand, onClose, expandClass, disabled, labels, t }) {
    const toggle = labels ? (expanded ? labels.restore : labels.expand)
        : expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details');
    const close = labels ? labels.close : t('إغلاق التفاصيل', 'Close details');

    return <header className="admin-review-detail-heading">
        {children}
        <div className="admin-review-detail-controls">
            <button type="button" className={'admin-outline admin-icon-button ' + expandClass} disabled={disabled}
                aria-label={toggle} title={labels ? toggle : undefined} onClick={onExpand}>
                <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
            </button>
            <button type="button" className="admin-outline admin-icon-button" disabled={disabled}
                aria-label={close} title={labels ? close : undefined} onClick={onClose}>
                <AdminIcon name="close" />
            </button>
        </div>
    </header>;
}
