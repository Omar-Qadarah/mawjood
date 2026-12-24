import DirectoryFilters from './DirectoryFilters.jsx';
import { DirectoryLayout } from './DirectoryLayout';
import { Favorites } from './Favorites';

export default function DirectoryToolbar({ mobile, fields, t, activeCount, language, layout, heading, status, children }) {
    return <>
        {!mobile && <div className="directory-toolbar">{fields}</div>}
        {!mobile && children}
        <div className="directory-result-head" ref={heading}>
            {mobile && <DirectoryFilters extra={children} t={t} count={activeCount}>{fields}</DirectoryFilters>}
            <Favorites language={language} />
            <DirectoryLayout {...layout} language={language} />
            <h2>{t('نتائج البحث', 'Search results')}</h2>
            {status != null && <span role="status">{status}</span>}
        </div>
    </>;
}
