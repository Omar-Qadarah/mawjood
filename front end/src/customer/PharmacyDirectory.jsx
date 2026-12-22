import { DirectoryLayout, useDirectoryLayout } from './DirectoryLayout';
import { Favorites } from './Favorites';
import { useNavigation } from 'react-router';
import DirectoryFilters from './DirectoryFilters.jsx';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useEffect, useRef, useState } from 'react';
import PublicImage from './PublicImage.jsx';
import CustomerHomeFooter from '../components/auth/CustomerHomeFooter.jsx';
import { cityLabel, regionLabel } from '../features/pharmacies/pharmacyData.js';
import { searchPharmacies } from '../services/pharmacyDirectory';
import { request } from '../services/laravel';
import CustomerIcon from './CustomerIcon';
import CustomerSearchAddress from './CustomerSearchAddress';
import PharmacyDirectoryCard from './PharmacyDirectoryCard';
import { directoryImage } from './directoryImage';
import PharmacyDirectoryPagination from './PharmacyDirectoryPagination';
import '../admin/admin.css';
import './reservation.css';
import './medicine-results.css';
import './medicine-directory.css';
import './pharmacy-directory.css';

const defaults = { governorate: '', city: '', search: '', open_now: false, sort: '' };
const photoRegions = [['Amman', 'Irbid'], ['Aqaba', 'Zarqa']];

export default function PharmacyDirectory({ language, governorate }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const number = new Intl.NumberFormat(t('ar-JO', 'en-JO'), { maximumFractionDigits: 1 });
    const initial = new URLSearchParams(location.search);
    const [filters, setFilters] = useState({ ...defaults, governorate });
    const [input, setInput] = useState('');
    const [response, setResponse] = useState(null);
    const [heroPhotos, setHeroPhotos] = useState({});
    const [failedPhotos, setFailedPhotos] = useState([]);
    const [pin, setPin] = useState(null);
    const [ignoreSaved, setIgnoreSaved] = useState(initial.get('location') === 'none');
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(false);
    const layout = useDirectoryLayout();
    const heading = useRef(null);
    const destination = useNavigation().location;
    const leaving = Boolean(destination && destination.pathname !== '/pharmacy-directory');

    useEffect(() => {
        if (leaving) return;
        const controller = new AbortController();
        request('/customer/home', { signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) {
                setHeroPhotos(Object.fromEntries(data.governorates.map(item => [item.id, item.photo_url])));
            }
        }).catch(() => {});
        return () => controller.abort();
    }, [leaving]);

    useEffect(() => {
        if (leaving) return;
        const controller = new AbortController();
        setBusy(true);
        setError(false);
        searchPharmacies('/pharmacy-directory/search?lang=' + language, { ...filters, ...pin, page, ignore_saved_location: ignoreSaved }, controller.signal)
            .then(data => { if (!controller.signal.aborted) setResponse(data); })
            .catch(() => { if (!controller.signal.aborted) setError(true); })
            .finally(() => { if (!controller.signal.aborted) setBusy(false); });
        return () => controller.abort();
    }, [filters, page, pin, ignoreSaved, retry, leaving]);

    function update(change) {
        setFilters(current => ({ ...current, ...change }));
        setPage(1);
    }

    const clearFilters = <button type="button" className="directory-secondary" onClick={() => {
        setInput('');
        setFilters({ ...defaults, per_page: filters.per_page });
        setPage(1);
    }}>{t('مسح الفلاتر', 'Clear filters')}</button>;

    function submit(event) {
        event.preventDefault();
        event.currentTarget.querySelector('input[type="search"]')?.blur();
        update({ search: input.trim() });
        heading.current?.scrollIntoView({ block: 'start' });
    }

    function changePage(next) {
        setPage(next);
        heading.current?.scrollIntoView({ block: 'start' });
    }

    const pharmacies = response?.pharmacies;
    const defaultSort = response?.location?.source ? 'near' : 'asc';
    const searchLabel = t('اسم الصيدلية أو الحي', 'Pharmacy or neighbourhood');

    const activeCount = [filters.governorate, filters.city, filters.open_now, filters.sort && filters.sort !== defaultSort].filter(Boolean).length;

    return <>
        <main className="directory-page pharmacy-directory-page" aria-labelledby="directory-title">
            <header className="directory-head">
                <div className="directory-collage" aria-hidden="true">
                    {photoRegions.map(group => <div className="directory-hero-side" key={group[0]}>
                        {group.map(region => <div className="directory-hero-tile" key={region}>
                            {heroPhotos[region] && !failedPhotos.includes(region) && <PublicImage maxWidth={480} fetchPriority="high" src={directoryImage(heroPhotos[region])} alt="" decoding="async"
                                onError={() => setFailedPhotos(current => [...current, region])} />}
                        </div>)}
                    </div>)}
                </div>
                <div className="directory-intro">
                    <h1 id="directory-title">{t('دليل الصيدليات', 'Pharmacies')}</h1>
                    <p>{t('تصفّح الصيدليات وابحث بالاسم أو الحي.', 'Browse pharmacies and search by name or neighbourhood.')}</p>
                    <form className="directory-hero-search" role="search" onSubmit={submit}>
                        <div className="pharmacy-directory-query">
                            <CustomerIcon name="search" />
                            <input type="search" enterKeyHint="search" dir={input ? 'auto' : undefined} placeholder={searchLabel} aria-label={searchLabel} autoComplete="off"
                                maxLength={100} value={input} onChange={event => setInput(event.target.value)} />
                        </div>
                        <button type="submit" className="directory-action">{t('بحث', 'Search')}</button>
                    </form>
                </div>
            </header>
            <DirectoryFilters t={t} count={activeCount}>
                <label>{t('المحافظة', 'Governorate')}
                    <select value={filters.governorate} onChange={event => update({ governorate: event.target.value, city: '' })}>
                        <option value="">{t('جميع المحافظات', 'All governorates')}</option>
                        {response?.governorates.map(region => <option key={region} value={region}>{regionLabel(region, language)}</option>)}
                    </select>
                </label>
                <label>{t('المدينة', 'City')}
                    <select value={filters.city} disabled={busy} onChange={event => update({ city: event.target.value })}>
                        <option value="">{t('جميع المدن', 'All cities')}</option>
                        {response?.cities.map(city => <option key={city} value={city}>{cityLabel(city, language)}</option>)}
                    </select>
                </label>
                <label className="directory-check"><input type="checkbox" checked={filters.open_now}
                    onChange={event => update({ open_now: event.target.checked })} />{t('المفتوحة الآن', 'Open now')}</label>
                <label>{t('الترتيب', 'Sort')}
                    <select value={filters.sort || defaultSort} onChange={event => update({ sort: event.target.value })}>
                        <option value="open">{t('المفتوحة أولًا', 'Open first')}</option>
                        <option value="rating">{t('الأعلى تقييمًا', 'Top rated')}</option>
                        <option value="near">{t('الأقرب إليك', 'Nearest to you')}</option>
                        <option value="asc">{t('الاسم تصاعديًا', 'Name ascending')}</option>
                        <option value="desc">{t('الاسم تنازليًا', 'Name descending')}</option>
                    </select>
                </label>
                {clearFilters}
            </DirectoryFilters>
            {(filters.sort || defaultSort) === 'near' && <div className="pharmacy-directory-location">
                <CustomerSearchAddress searchPin={pin} location={response?.location}
                    onPinChange={point => { setPin(point); setIgnoreSaved(true); setPage(1); }}
                    onUseSaved={() => { setPin(null); setIgnoreSaved(false); setPage(1); }} />
            </div>}
            <div className="directory-result-head" ref={heading}>
                <Favorites language={language} />
                <DirectoryLayout {...layout} language={language} />
                <h2>{t('نتائج البحث', 'Search results')}</h2>
                {pharmacies && <span role="status">{number.format(pharmacies.total)}</span>}
            </div>
            <div className="directory-grid" ref={layout.grid} data-list={layout.list || undefined} aria-busy={busy}>
                {busy ? <Skeleton variant="product" count={8} label={t('جارٍ تحميل الصيدليات…', 'Loading pharmacies…')} />
                    : error ? <div className="directory-status">
                        <Toast error>{t('تعذّر تحميل دليل الصيدليات.', 'The pharmacy directory could not be loaded.')}</Toast>
                        <button type="button" className="directory-secondary" onClick={() => setRetry(current => current + 1)}>
                            {t('إعادة المحاولة', 'Try again')}
                        </button>
                    </div> : pharmacies?.data.length ? pharmacies.data.map((pharmacy, index) =>
                        <PharmacyDirectoryCard priority={index < 2} key={pharmacy.id} {...{ pharmacy, language, number }} />)
                    : <div className="directory-status"><p>{t('لا توجد نتائج مطابقة.', 'No matching results.')}</p>
                        {(activeCount > 0 || filters.search) && clearFilters}
                    </div>}
            </div>
            {pharmacies && <PharmacyDirectoryPagination key={pharmacies.current_page} {...{ busy, number, t }}
                current={pharmacies.current_page} last={pharmacies.last_page} size={filters.per_page ?? pharmacies.per_page}
                sizes={response.per_page_options}
                onSize={per_page => update({ per_page })} onPage={changePage} />}
        </main>
        <CustomerHomeFooter language={language} searchTarget={'/search?lang=' + language + '#medicine-query'} />
    </>;
}
