import { laravelSettings } from '../services/laravel.js';
const label = laravelSettings.language === 'ar' ? 'اقرأ وصفة طبية' : 'Read prescription';

export default function PrescriptionSearchField({ href, children }) {
    return <div className="medicine-prescription-field">
        {children}
        <a className="medicine-prescription-link" href={href} aria-label={label} title={label}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m4-6h8m-8 3h8m-8 3h5" />
            </svg>
        </a>
    </div>;
}
