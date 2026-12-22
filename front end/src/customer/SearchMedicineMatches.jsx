import Toast from '../components/Toast.jsx';
import { useEffect, useRef, useState } from 'react';
import { request } from '../services/laravel';
import { MedicinePackageImage } from './CatalogCard';
import { directoryImage } from './directoryImage';
import { medicinePackFormatters } from './medicine-pack-format';

export default function SearchMedicineMatches({ matches, queryKey, selectedId, onPick, onPage, arabic }) {
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    const inFlight = useRef(null);
    const t = (ar, en) => arabic ? ar : en;
    const format = new Intl.NumberFormat(t('ar-JO', 'en-JO')).format;
    const { strengthFor, sizeFor } = medicinePackFormatters(t('ar', 'en'));
    const name = item => arabic ? item.name_ar || item.name_en : item.name_en || item.name_ar;
    const { data, total, current_page: page, last_page: last } = matches;

    useEffect(() => () => inFlight.current?.abort(), []);

    async function changePage(target) {
        if (target < 1 || target > last || pending) return;
        const controller = new AbortController();
        inFlight.current = controller;
        const query = new URLSearchParams(queryKey);
        query.set('matches', 'only');
        query.set('matches_page', target);
        setFailed(false);
        setPending(true);
        try {
            const response = await request('/medicines/search', { query, signal: controller.signal });
            if (!controller.signal.aborted) onPage(response.matches);
        } catch {
            if (!controller.signal.aborted) setFailed(true);
        } finally {
            if (!controller.signal.aborted) setPending(false);
        }
    }

    return <section className="search-matches" aria-labelledby="search-matches-title" aria-busy={pending}>
        <header>
            <h2 id="search-matches-title">{t('الأدوية المطابقة', 'Matching medicines')} <span>({format(total)})</span></h2>
            {selectedId ? <button type="button" className="search-pack-reset" onClick={() => onPick(null)}>
                {t('عرض الكل', 'Show all')}
            </button> : last > 1 && <nav aria-label={t('صفحات الأدوية', 'Medicine pages')}>
                <button type="button" disabled={pending || page === 1} onClick={() => changePage(page - 1)}
                    aria-label={t('الأدوية السابقة', 'Previous medicines')}><span aria-hidden="true">‹</span></button>
                <bdi dir="ltr" aria-live="polite">{format(page)} / {format(last)}</bdi>
                <button type="button" disabled={pending || page === last} onClick={() => changePage(page + 1)}
                    aria-label={t('الأدوية التالية', 'Next medicines')}><span aria-hidden="true">›</span></button>
            </nav>}
        </header>
        {failed && <Toast error>{t('تعذّر تحميل الأدوية. حاول مرة أخرى.', 'Could not load medicines. Please try again.')}</Toast>}
        <div className="search-pack-grid">
            {data.map(pack => {
                const selected = selectedId === String(pack.id);
                const ingredients = pack.ingredients.map(name).filter(Boolean).join(t('، ', ', '));
                const details = [strengthFor(pack), sizeFor(pack)].filter(Boolean).join(' · ');
                return <button type="button" key={pack.id} className="search-pack-choice" aria-pressed={selected}
                    disabled={pending} onClick={() => onPick(selected ? null : pack)}
                    aria-label={[selected ? t('إلغاء اختيار', 'Deselect') : t('عرض صيدليات', 'Show pharmacies for'), name(pack), details].filter(Boolean).join(' · ')}>
                    <MedicinePackageImage photo={directoryImage(pack.photo_url)} width="70" height="68" decoding="async" />
                    <span className="search-pack-info">
                        <strong><bdi>{name(pack)}</bdi></strong>
                        {ingredients && <small><bdi>{ingredients}</bdi></small>}
                        {details && <bdi>{details}</bdi>}
                    </span>
                    <span className="search-pack-mark" aria-hidden="true">{selected ? '✓' : ''}</span>
                </button>;
            })}
        </div>
    </section>;
}
