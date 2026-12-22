import CustomerLayout from '../layouts/CustomerLayout';
import { Favorite, useFavorites, refresh } from '../customer/Favorites';
import '../customer/booking-theme.css';

export default function FavoritesPage(page) {
    const { language } = page;
    const ar = language === 'ar';
    const { items, status } = useFavorites();
    return <CustomerLayout page={page} footer>
        <main className="mw-favorites-page">
            <h1>{ar ? 'المفضلة' : 'Favorites'}</h1>
            {!page.accountId && <p>{ar ? 'محفوظة في هذا المتصفح' : 'Saved in this browser'}</p>}
            {status === 'error' && <button className="mw-draft-action" onClick={() => refresh()}>
                {ar ? 'تعذّر تحميل المفضلة. أعد المحاولة' : 'Could not load favorites. Retry'}
            </button>}
            {status === 'loading' && <p role="status">{ar ? 'جاري التحميل…' : 'Loading…'}</p>}
            {status === 'ready' && <div className="mw-favorites-groups">
                {['medicine', 'pharmacy'].map(type => {
                    const group = [...items.values()].filter(item => item.type === type).reverse();
                    const drug = type === 'medicine';

                    return <section key={type}>
                        <h2>{drug ? (ar ? 'الأدوية' : 'Medicines') : (ar ? 'الصيدليات' : 'Pharmacies')} ({group.length})</h2>
                        <a href={'/' + type + '-directory?lang=' + language}>{ar ? 'تصفّح الدليل' : 'Browse directory'}</a>
                        {!group.length && <p>{ar ? 'اضغط على القلب للحفظ هنا.' : 'Tap a heart to save it here.'}</p>}
                        {group.map(item => {
                            const localized = item.names?.[language];
                            const name = typeof localized === 'string' && localized ? localized : item.name;
                            return <div className="mw-saved-row" key={item.id}>
                            <a href={drug
                                ? '/search?' + new URLSearchParams({ lang: language, medicine_id: item.id, search: name, in_stock: 1, radius: 'all' })
                                : '/pharmacies/' + item.id + '?lang=' + language}>
                                <bdi>{name}</bdi>
                                {typeof item.detail === 'string' && item.detail && <small><bdi>{item.detail}</bdi></small>}
                            </a>
                            <Favorite {...item} name={name} language={language} />
                            </div>;
                        })}
                    </section>;
                })}
            </div>}
        </main>
    </CustomerLayout>;
}
