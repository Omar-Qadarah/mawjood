import CatalogFrame from '../customer/CatalogFrame';
import { RecentViews } from '../customer/ProfileActions';
import useCardMotion from '../customer/useCardMotion';
import Skeleton from '../components/Skeleton';
import { useRef, useState } from 'react';
import { MedicinePackageImage } from '../customer/CatalogCard';
import PharmacyPhoto from '../customer/PharmacyPhoto';
import { directoryImage } from '../customer/directoryImage';
import { cityLabel } from '../features/pharmacies/pharmacyData';
import CustomerLayout from '../layouts/CustomerLayout';
import { Favorite, useFavorites, refresh } from '../customer/Favorites';
import '../customer/booking-theme.css';

function SavedCard({ item, language, guest }) {
    const drug = item.type === 'medicine';
    // Guest favorites keep only local metadata. Resolve images from the public catalog by ID.
    const photo = guest
        ? drug ? '/api/v1/medicines/catalog/' + item.id + '/package-photo' : '/pharmacies/' + item.id + '/photos/cover'
        : item.photo;
    const name = item.names?.[language] || item.name;
    const detail = item.city ? cityLabel(item.city, language) : item.detail;
    const href = drug
        ? '/search?' + new URLSearchParams({ lang: language, medicine_id: item.id, search: name, in_stock: 1, radius: 'all' })
        : '/pharmacies/' + item.id + '?lang=' + language;

    return <CatalogFrame className="mw-favorite-card" data-offer-id={item.id}>
        <a href={href}>
            <div className="mw-favorite-photo capture-media" data-kind={item.type}>
                {drug ? <MedicinePackageImage photo={directoryImage(photo)} maxWidth={480} decoding="async" />
                    : <PharmacyPhoto cover={photo} photo={guest ? '/pharmacies/' + item.id + '/photos/profile' : null} />}
            </div>
            <strong><bdi>{name}</bdi></strong>
            {detail && <small><bdi>{detail}</bdi></small>}
            <span className="capture-action">{drug ? (language === 'ar' ? 'عرض الصيدليات' : 'Show pharmacies')
                : (language === 'ar' ? 'عرض الصيدلية' : 'View pharmacy')}</span>
        </a>
        <Favorite {...item} name={name} language={language} />
    </CatalogFrame>;
}

export default function FavoritesPage(page) {
    const { language } = page;
    const ar = language === 'ar';
    const { items, status } = useFavorites();
    const [choice, choose] = useState(null);
    const labels = { medicine: ar ? 'الأدوية' : 'Medicines', pharmacy: ar ? 'الصيدليات' : 'Pharmacies' };
    const groups = { medicine: [], pharmacy: [] };
    for (const item of [...items.values()].reverse()) groups[item.type].push(item);
    const selected = choice ?? (!groups.medicine.length && groups.pharmacy.length ? 'pharmacy' : 'medicine');

    const swipe = useRef(null);
    function beginSwipe(event) {
        swipe.current = null;
        if (event.touches.length !== 1 || innerWidth > 767) return;
        const { clientX: x, clientY: y } = event.touches[0];
        if (x < 24 || x > innerWidth - 24) return;
        swipe.current = { x, y, time: event.timeStamp };
    }
    function endSwipe(event) {
        const start = swipe.current;
        swipe.current = null;
        if (!start || event.touches.length || event.timeStamp - start.time > 800) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        if (Math.abs(dx) < 56 || Math.abs(dx) < 1.6 * Math.abs(touch.clientY - start.y)) return;
        choose((ar ? dx > 0 : dx < 0) ? 'pharmacy' : 'medicine');
    }
    const grid = useRef(null);
    useCardMotion(grid, items, selected);
    return <CustomerLayout page={page} footer>
        <main className="mw-favorites-page" onTouchStart={beginSwipe} onTouchEnd={endSwipe}
            onTouchCancel={() => { swipe.current = null; }}>
            <h1>{ar ? 'المفضلة' : 'Favorites'}</h1>
            {!page.accountId && <p>{ar ? 'محفوظة في هذا المتصفح' : 'Saved in this browser'}</p>}
            {status === 'error' && <button className="mw-draft-action" onClick={() => refresh()}>
                {ar ? 'تعذّر تحميل المفضلة. أعد المحاولة' : 'Could not load favorites. Retry'}
            </button>}
            {status === 'loading' && <div className="mw-favorites-grid">
                <Skeleton variant="product" count={4} label={ar ? 'جاري التحميل…' : 'Loading…'} />
            </div>}
            {status === 'ready' && <>
                <div className="mw-favorites-tools">
                    <div className="mw-favorites-toggle" role="group" aria-label={ar ? 'نوع المفضلة' : 'Favorite type'}>
                        {Object.entries(labels).map(([type, label]) =>
                            <button key={type} type="button" aria-pressed={type === selected} onClick={() => choose(type)}>
                                {label}<span>{groups[type].length}</span>
                            </button>)}
                    </div>
                    <a href={'/' + selected + '-directory?lang=' + language}>{ar ? 'تصفّح الدليل' : 'Browse directory'}</a>
                </div>
                <div ref={grid} className="mw-favorites-grid">
                    {groups[selected].map(item => <SavedCard key={item.type + item.id} item={item} language={language} guest={!page.accountId} />)}
                </div>
                {!groups[selected].length && <section className="mw-context-panel" role="status">
                    <strong>{selected === 'medicine' ? (ar ? 'لا توجد أدوية محفوظة' : 'No saved medicines')
                        : (ar ? 'لا توجد صيدليات محفوظة' : 'No saved pharmacies')}</strong>
                    <p>{ar ? 'اضغط على القلب في الدليل لإضافة أول عنصر.' : 'Tap a heart in the directory to save your first item.'}</p>
                </section>}
                <RecentViews language={language} />
            </>}
        </main>
    </CustomerLayout>;
}
