import Skeleton from '../Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import SmartMedicineButton from '../../customer/SmartMedicineButton.jsx';
import { recordGroups } from './toolbarActions.js';

export default function ToolbarSearchDialog({ ui, dialog, setQuery, setRemote, searchInput, prompt, query, searchEndpoint, activePage,
    locale, busy, results, term, currentResults, onSearchSelect, setRevision }) {
    return <dialog className="owner-toolbar-dialog" aria-label={ui.search} ref={dialog} onClose={() => { setQuery(''); setRemote(null); }} onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.current.close();
    }}>
        <header><strong>{ui.search}</strong><button type="button" onClick={() => dialog.current.close()}>{ui.close}</button></header>
        <div className="smart-medicine-query smart-medicine-inline">
            <input ref={searchInput} type="search" aria-label={prompt} placeholder={prompt} value={query} maxLength={150}
                onChange={event => setQuery(event.target.value)} />
            {(searchEndpoint || ['inventory', 'stock-history'].includes(activePage)) && <SmartMedicineButton language={locale}
                value={query} onResult={setQuery} />}
        </div>
        <div className="owner-toolbar-results" aria-busy={busy}>
            {results.map(item => (
                <button type="button" key={item.id} onClick={() => { dialog.current.close(); item.run(); }}>{item.name}</button>
            ))}
            {term && Object.entries(recordGroups).map(([section, title]) => {
                const hits = currentResults?.data?.[section];
                if (!hits?.length) return null;
                return <section key={section} className="owner-toolbar-result-group" aria-label={title[locale === 'ar' ? 0 : 1]}>
                    <h3>{title[locale === 'ar' ? 0 : 1]}</h3>
                    {hits.map(hit => <button key={hit.id} type="button" onClick={() => {
                        dialog.current.close();
                        onSearchSelect?.({ id: hit.id, section });
                    }}>
                        <bdi>{hit[locale] || hit.en || hit.ar}</bdi>
                        <small dir="auto">{[section === 'customers' ? displayEmail(hit.detail) : hit.detail, hit['detail_' + locale]].filter(Boolean).join(' · ')}</small>
                    </button>)}
                </section>;
            })}
            {busy && <Skeleton variant="notification" count={2} label={ui.loading} />}
            {currentResults?.error && <p role="status"><button type="button" onClick={() => setRevision(value => value + 1)}>{ui.failed}</button></p>}
            {term && !busy && !currentResults?.error && !results.length && !Object.values(currentResults?.data || {}).some(hits => hits.length) && <p>{ui.empty}</p>}
        </div>
    </dialog>;
}
