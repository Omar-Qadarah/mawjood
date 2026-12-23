import '../../customer/reference-brand.css';
import './management-filters.css';

export default function ManagementHeading({ owner, t }) {
    return <div className="management-filter-heading">
        <strong className="reference-brand"><span className="reference-mark" aria-hidden="true" />{t('موجود', 'Mawjood')}</strong>
        <span>{owner ? t('لوحة المالك', 'Owner panel') : t('لوحة الأدمن', 'Admin panel')}</span>
    </div>;
}
