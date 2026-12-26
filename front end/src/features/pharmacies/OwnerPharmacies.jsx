import { pageSizePreference } from '../../components/pageSizePreference.js';
import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import OwnerTable, { normalizeTableText, ownerTableDefaults } from '../../components/table/OwnerTable.jsx';
import { directory, insuranceCompanies, pharmacyDetails, savePharmacy, suggestInsurer } from './pharmacyApi.js';
import { cityLabel, displayStatus, nameFor, pharmacyStatus, regionLabel } from './pharmacyData.js';
import PharmacyIcon from './PharmacyIcon.jsx';
import './pharmacies.css';

const Details = lazy(() => import('./PharmacyDetails.jsx'));
const Editor = lazy(() => import('./PharmacyEditor.jsx'));

const preference = pageSizePreference('owner.pharmacies');

export default function OwnerPharmacies({ language, theme, pharmacyId, onOpen, onLanguage, onTheme, onRegistered, shortcut }) {
    const i = language === 'ar' ? 0 : 1;
    const t = (ar,en) => i ? en : ar;
    const [table, setTable] = useState(() => ({ ...ownerTableDefaults, size: preference.read() }));
    const [status, setStatus] = useState('');
    const [directoryResult, setDirectory] = useState(null);
    const [detail, setDetail] = useState(null);
    const [companyResult, setCompanies] = useState(null);
    const [editing, setEditing] = useState('');
    const [revision, setRevision] = useState(0);
    const [notice, setNotice] = useState(false);
    const rows = useRef(null);
    const activeShortcut = useRef(null);
    const selected = detail?.id === pharmacyId ? detail.data : null;

    useEffect(() => {
        if (pharmacyId) return;
        const controller = new AbortController();
        directory(controller.signal).then(data => {
            if (!controller.signal.aborted) setDirectory({ data });
        }).catch(error => { if (!controller.signal.aborted) setDirectory({ error }); });
        return () => controller.abort();
    }, [pharmacyId, revision]);

    useEffect(() => {
        if (!pharmacyId) return;
        const controller = new AbortController();
        pharmacyDetails(pharmacyId, controller.signal).then(data => {
            if (!controller.signal.aborted) setDetail({ id:pharmacyId, data });
        }).catch(error => {
            if (!controller.signal.aborted) setDetail({ id:pharmacyId, error });
        });
        return () => controller.abort();
    }, [pharmacyId, revision]);

    const needsCompanies = Boolean(pharmacyId || editing);
    useEffect(() => {
        if (!needsCompanies) return;
        const controller = new AbortController();
        insuranceCompanies(controller.signal).then(data => {
            if (!controller.signal.aborted) setCompanies({ data });
        }).catch(error => {
            if (!controller.signal.aborted) setCompanies({ error });
        });
        return () => controller.abort();
    }, [needsCompanies, revision]);

    useEffect(() => {
        if (!shortcut || shortcut === activeShortcut.current) return;
        activeShortcut.current = shortcut;
        if (shortcut.action === 'addPharmacy') setEditing('add');
    }, [shortcut]);

    function open(id) {
        setDetail(null);
        setEditing('');
        setNotice(false);
        onOpen(id);
    }

    async function save(payload, files) {
        const isNew = editing === 'add';
        const id = await savePharmacy(isNew ? null : selected.site, isNew ? null : selected.review, payload, files);
        setEditing('');
        setNotice(true);
        setDetail(null);
        if (isNew) {
            onRegistered();
            onOpen(id);
        }
        setRevision(value => value + 1);
    }

    const columns = [
        ['name', t('الصيدلية', 'Pharmacy')],
        ['governorate', t('المحافظة', 'Governorate')],
        ['city', t('المدينة', 'City')],
        ['status', t('الحالة', 'Status')],
    ];
    const getSort = (site,key) => ({
        name:nameFor(site,language),
        governorate:regionLabel(site.governorate,language),
        city:cityLabel(site.city,language),
        status:(pharmacyStatus[displayStatus(site)] || pharmacyStatus.pending)[i],
    })[key];
    const query = normalizeTableText(table.query);
    const collator = new Intl.Collator(language,{ numeric:true });
    const items = (directoryResult?.data || []).filter(site => (!status || displayStatus(site) === status) &&
        (!query || [site.name_ar,site.name_en,site.license_no,site.address,site.city,cityLabel(site.city,language),regionLabel(site.governorate,language)]
            .some(term => normalizeTableText(term || '').includes(query))));
    if (table.order) items.sort((a,b) => table.order * collator.compare(getSort(a,table.sort),getSort(b,table.sort)));
    const title = pharmacyId && selected ? nameFor(selected.site,language) : t('صيدلياتي','My pharmacies');
    const companies = companyResult?.data || [];
    const loaded = pharmacyId ? detail?.id === pharmacyId && (detail.error || selected && companyResult) : directoryResult;
    const failed = pharmacyId ? detail?.id === pharmacyId && detail.error : directoryResult?.error;
    const refresh = () => {
        if (pharmacyId) setDetail(null);
        else setDirectory(null);
        setRevision(value => value + 1);
    };
    const buttons = <div className="managed-heading-actions">
        <button type="button" className="today-outline" aria-pressed={theme === 'dark'} aria-label={t('الوضع الداكن','Dark mode')} onClick={onTheme}>{theme === 'dark' ? '☀' : '☾'}</button>
        <button type="button" className="today-outline" lang={t('en','ar')} onClick={onLanguage}>{t('English','العربية')}</button>
    </div>;
    const statusOptions = ['active','new','edit','rejected','suspended'];

    return <div className={`owner-today owner-my-pharmacies${pharmacyId ? ' managed-pharmacy' : ''}`} data-screen="my-pharmacies">
        <section className={pharmacyId ? 'managed-page' : 'owner-today-list managed-directory'}>
            <header className="managed-heading"><h2 title={title}>{title}</h2>{buttons}</header>
            {notice && <Toast>{t('أُرسل الطلب إلى مسؤول النظام للمراجعة.', 'The request was sent for admin review.')}</Toast>}
            {!loaded && <Skeleton variant="table" label={t('جارٍ تحميل الصيدليات','Loading pharmacies')} />}
            {failed && <p className="managed-request"><Toast error>{t('تعذّر تحميل الصيدليات.', 'Pharmacies could not be loaded.')}</Toast>
                <button type="button" className="today-outline" onClick={refresh}>{t('إعادة المحاولة','Try again')}</button></p>}
            {pharmacyId ? selected && <Suspense fallback={<Skeleton variant="detail" />}><Details language={language} details={selected} companies={companies}
                onEdit={() => setEditing('edit')} onRefresh={refresh} onSuggest={async (name,id) => { await suggestInsurer(pharmacyId,name,id); setRevision(value => value+1); }} /></Suspense>
                : <>
                    <div className="managed-directory-filters">
                        <div className="managed-search-row">
                            <label><PharmacyIcon name="search" /><ManagementSearchInput language={language} maxLength={100} value={table.query} aria-label={t('ابحث عن صيدلية','Search pharmacies')}
                                placeholder={t('ابحث عن صيدلية','Search pharmacies')} onChange={event => setTable(value => ({ ...value, query:event.target.value, page:1 }))} /></label>
                            <ManagementFilters owner language={language}
                                count={[status].filter(Boolean).length} onClear={() => { setStatus(''); setTable(value => ({ ...value, page: 1 })); }}>
                                <select aria-label={t('الحالة','Status')} value={status} onChange={event => {
                                    setStatus(event.target.value); setTable(value => ({ ...value,page:1 }));
                                }}><option value="">{t('كل الحالات','All statuses')}</option>
                                    {statusOptions.map(key => <option key={key} value={key}>{pharmacyStatus[key][i]}</option>)}</select>
                            </ManagementFilters>
                            <button type="button" className="today-primary" onClick={() => setEditing('add')}><PharmacyIcon name="add" />{t('إضافة صيدلية','Add pharmacy')}</button>
                        </div>
                    </div>
                    {directoryResult?.data && <OwnerTable language={language} columns={columns} state={table} items={items} rowsRef={rows}
                        onChange={changes => {
                            if (changes.size) preference.save(changes.size);
                            setTable(value => ({ ...value, ...changes }));
                        }} resultsLabel={t('جدول صيدلياتي','My pharmacies table')}
                        empty={<div className="managed-empty">
                            <p role="status">{directoryResult.data.length ? t('لا توجد صيدليات تطابق البحث أو عوامل التصفية.', 'No pharmacies match your search or filters.')
                                : t('ليست لديك صيدليات مسجّلة. يمكنك إضافة صيدلية لإرسال الطلب للمراجعة.', 'No pharmacies yet. You can add a pharmacy to submit it for review.')}</p>
                            {directoryResult.data.length > 0 && <button type="button" className="today-outline" onClick={() => {
                                setStatus('');
                                setTable(previous => ({ ...previous, query:'', page:1 }));
                            }}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}
                        </div>}
                        renderRow={site => <button type="button" className="owner-today-row managed-pharmacy-row" data-pharmacy-row={site.id} key={site.id} onClick={() => open(site.id)}>
                            <span className="managed-table-identity">
                                {site.profile_photo_url ? <img className="managed-photo-profile" src={site.profile_photo_url} loading="lazy" alt="" /> : <span className="managed-photo-profile"><PharmacyIcon name="store" /></span>}
                                <span><strong>{nameFor(site,language)}</strong><small>{nameFor(site, i ? 'ar' : 'en')}</small></span>
                            </span>
                            <span><bdi>{getSort(site,'governorate')}</bdi></span>
                            <span><bdi>{getSort(site,'city')}</bdi></span>
                            <span><span className="managed-status owner-portal-badge" data-status={['new','edit'].includes(displayStatus(site)) ? 'pending' : displayStatus(site)}>{getSort(site,'status')}</span></span>
                        </button>} />}
                </>}
        </section>
        {editing && companyResult?.error && <div className="managed-request">
            <Toast error>{t('تعذّر تحميل شركات التأمين.', 'Insurance companies could not be loaded.')}</Toast>
            <button type="button" className="today-outline" onClick={() => { setCompanies(null); setRevision(value => value+1); }}>{t('إعادة المحاولة','Try again')}</button>
            <button type="button" className="today-outline" onClick={() => setEditing('')} aria-label={t('إغلاق','Close')} data-portal-close="">×</button>
        </div>}
        {editing && companyResult?.data && (editing === 'add' || selected) && <Suspense fallback={<Skeleton variant="detail" />}>
            <Editor key={editing} language={language} theme={theme} companies={companies} site={editing === 'edit' ? selected.site : null}
                review={editing === 'edit' ? selected.review : null} onSave={save} onClose={() => setEditing('')} />
        </Suspense>}
    </div>;
}
