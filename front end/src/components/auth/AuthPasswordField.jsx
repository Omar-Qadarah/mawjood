import { useState } from 'react';
import { Icon } from '../../../resources/js/admin/ui.jsx';

export default function AuthPasswordField({ label, language, id, ...input }) {
    const [visible, setVisible] = useState(false);
    const t = (ar, en) => language === 'ar' ? ar : en;
    return <div className="account-password">
        <label htmlFor={id}>{label}</label>
        <div>
            <input {...input} id={id} dir="ltr" type={visible ? 'text' : 'password'} required />
            <button type="button" aria-pressed={visible} onClick={() => setVisible(value => !value)}
                aria-label={visible ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')}>
                <Icon name={visible ? 'viewOff' : 'view'} />
            </button>
        </div>
    </div>;
}
