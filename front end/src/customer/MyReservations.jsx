import { pageSizePreference } from '../components/pageSizePreference.js';
import PageSizeField from '../components/fields/PageSizeField';
import PageControls from '../components/PageControls';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import useLiveRead from '../hooks/useLiveRead.js';
import { Fragment, lazy, Suspense, useEffect, useState } from 'react';
import { useLoaderData, useNavigate } from 'react-router';
import { startDetail } from '../services/detailStartup';
import PublicImage from './PublicImage.jsx';
import { directoryImage } from './directoryImage.js';
import CustomerIcon from './CustomerIcon.jsx';
import CustomerHomeFooter from '../components/auth/CustomerHomeFooter.jsx';
import { refreshCheckout } from '../services/checkout';
import { listCustomerReservations } from '../services/reservations';
import LinkedPrescriptionReservations from './LinkedPrescriptionReservations';
import PickupCheckout, { clearHistoryCheckout } from './PickupCheckout';
import { readReservationDrafts, reviewDraftUrl } from './reservationDraft';
import { arabic, customerReservationStatuses, language, medicineName, pharmacyName,
    reservationDateTime, reservationDetailsUrl, reservationPrice } from './reservationLocale';
import './customer-reservations.css';

const LazyDetails = lazy(() => import('./CustomerReservationDetails.jsx'));
const t = (ar, en) => arabic ? ar : en;
const number = new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO');
const title = t('حجوزاتي', 'My reservations');
const loading = t('جارٍ تحميل الحجوزات…', 'Loading reservations…');
const searchUrl = '/search?lang=' + language + '#medicine-query';

const pageSizes = [3, 6, 9, 12, 18, 24];
const preference = pageSizePreference('customer.reservations', pageSizes, 9);

function PharmacyThumbnail({ src }) {
    const [failed, setFailed] = useState(null);
    return <span className="booking-store">
        {src && src !== failed
            ? <PublicImage src={directoryImage(src)} maxWidth={96} alt="" loading="lazy" onError={() => setFailed(src)} />
            : <CustomerIcon name="pharmacy" />}
    </span>;
}

const options = {
    newest: t('الأحدث أولًا', 'Newest first'),
    oldest: t('الأقدم أولًا', 'Oldest first'),
    amount_desc: t('المبلغ من الأعلى', 'Highest total'),
    amount_asc: t('المبلغ من الأقل', 'Lowest total'),
};

function listQuery(query, legacy = false) {
    const requested = Number(query.get('page'));
    const page = Number.isSafeInteger(requested) && requested > 0 && requested <= 2147483647 ? requested : 1;
    const sort = Object.hasOwn(options, query.get('sort')) ? query.get('sort') : 'newest';
    return { status: 'all', page, ...(!legacy && { sort, per_page: preference.read(query.get('per_page')) }) };
}

export async function startHistory(params, signal) {
    const query = listQuery(params);
    const response = listCustomerReservations(query, signal);
    const identity = await response.then(result => result.account, () => null);
    const take = startDetail(() => response,
        current => current.page === query.page && current.sort === query.sort && current.per_page === query.per_page, signal);
    return { take, identity };
}

function ReservationList({ checkoutReturn }) {
    const [drafts, setDrafts] = useState(() => Object.entries(readReservationDrafts()));
    const navigate = useNavigate();
    const historyStart = useLoaderData()?.historyStart;
    const query = new URLSearchParams(location.search);
    const legacyReturn = Boolean(checkoutReturn && !query.has('sort'));
    const filters = listQuery(query, legacyReturn);
    const { page, sort = 'newest', per_page: perPage = 10 } = filters;
    function showPage(next, order = sort, limit = legacyReturn ? 9 : perPage) {
        const params = new URLSearchParams(location.search);
        params.delete('reservation');
        params.delete('checkout');
        params.set('sort', order);
        params.set('per_page', limit);
        params.set('page', next);
        navigate('?' + params);
    }
    const [checkingPayment, setCheckingPayment] = useState(checkoutReturn?.outcome === 'returned');
    const [checkoutError, setCheckoutError] = useState('');
    const [result, setResult] = useState(null);
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(true);
    const [revision, setRevision] = useState(0);
    const [confirmation, setConfirmation] = useState('');

    useEffect(() => {
        function refresh(event) {
            if (!event.persisted) return;
            setDrafts(Object.entries(readReservationDrafts()));
            setRevision(value => value + 1);
        }
        addEventListener('pageshow', refresh);
        return () => removeEventListener('pageshow', refresh);
    }, []);

    useEffect(() => {
        if (!checkoutReturn) return;
        clearHistoryCheckout(checkoutReturn.id);
        if (checkoutReturn.outcome !== 'returned') return;
        const controller = new AbortController();
        refreshCheckout(checkoutReturn.id, controller.signal)
            .then(({ data }) => {
                if (!data?.paid) setCheckoutError(t('لم يؤكد Stripe الدفعة بعد.', 'Stripe has not confirmed the payment yet.'));
            })
            .catch(() => {
                if (!controller.signal.aborted) setCheckoutError(t('تعذّر التحقق من الدفع.', 'Could not check the payment.'));
            })
            .finally(() => { if (!controller.signal.aborted) setCheckingPayment(false); });
        return () => controller.abort();
    }, [checkoutReturn]);

    useEffect(() => {
        if (checkingPayment) return;
        const controller = new AbortController();
        setBusy(true);
        setError(false);
        const read = () => listCustomerReservations(filters, controller.signal);
        const request = historyStart && !revision && !checkoutReturn
            ? historyStart.then(take => take?.(filters, controller.signal) ?? read()) : read();
        request
            .then(data => {
                if (controller.signal.aborted) return;
                if (page > data.last_page) navigate('?lang=' + language + '&sort=' + sort + '&per_page=' + perPage + '&page=' + data.last_page, { replace: true });
                else setResult(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) { setResult(null); setError(true); }
            })
            .finally(() => { if (!controller.signal.aborted) setBusy(false); });
        return () => controller.abort();
    }, [page, revision, checkingPayment, sort, perPage, legacyReturn, navigate, historyStart]);

    useEffect(() => {
        if (result && checkoutReturn) document.getElementById('pickup-' + checkoutReturn.id)?.scrollIntoView({ block: 'nearest' });
    }, [Boolean(result), checkoutReturn]);

    useLiveRead('reservations', !busy && !checkingPayment, JSON.stringify([page, revision, sort, perPage, legacyReturn]),
        signal => listCustomerReservations(filters, signal),
        data => { setResult(data); setError(false); },
        result?.data.some(row => ['pending', 'confirmed'].includes(row.status)));

    const refresh = () => setRevision(current => current + 1);
    const checkoutProps = { page, sort: legacyReturn ? undefined : sort, perPage: legacyReturn ? undefined : perPage, onUpdated: refresh, checkoutReturn: checkoutReturn && { ...checkoutReturn, error: checkoutError } };

    return <main className="customer-bookings booking-history" aria-labelledby="my-bookings-title">
        <header className="customer-bookings-heading">
            <h1 id="my-bookings-title">{title}</h1>
            <a className="customer-booking-button booking-search" href={searchUrl}><CustomerIcon name="search" />{t('البحث عن دواء', 'Find medicine')}</a>
        </header>
        <div className="booking-tools">
            <span aria-live="polite">{!busy && result && t('عدد الحجوزات', 'Reservations') + ' · ' + number.format(result.total)}</span>
            <PageSizeField label={t('الحجوزات في الصفحة', 'Reservations per page')} name="per_page" value={perPage} sizes={pageSizes} format={number.format}
                onChange={size => showPage(1, sort, preference.save(size))}>
                {legacyReturn && <option value={10} disabled>{number.format(10)}</option>}
            </PageSizeField>
            <label>{t('ترتيب حسب', 'Sort by')}
                <select value={sort} onChange={event => showPage(1, event.target.value)}>
                    {Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>
        </div>
        {confirmation && <Toast>{confirmation}</Toast>}
        <section className="customer-bookings-list" aria-label={title} aria-busy={busy}>
            {busy ? <Skeleton variant="booking" count={6} label={loading} />
                : error ? <div className="customer-bookings-empty">
                    <Toast error>{t('تعذّر تحميل الحجوزات.', 'Could not load reservations.')}</Toast>
                    <button className="customer-booking-button" type="button" onClick={refresh}>{t('إعادة المحاولة', 'Try again')}</button>
                </div> : !result?.data.length ? <div className="customer-bookings-empty">
                    <strong>{t('لا توجد حجوزات بعد', 'No reservations yet')}</strong>
                    <p>{t('ابحث عن الدواء واختر الصيدلية لبدء حجزك الأول.', 'Find a medicine and choose a pharmacy to start your first reservation.')}</p>
                    <a className="mw-context-action" href={searchUrl}>{t('ابحث عن دواء', 'Find medicine')}</a>
                </div>
                : result.data.map(reservation => {
                    if (reservation.linked_reservations) return <div className="customer-bookings-empty" key={reservation.id}>
                        <LinkedPrescriptionReservations reservations={reservation.linked_reservations} reasons={result.cancellation_reasons}
                            onCancelled={entry => {
                                setConfirmation(t('تم إلغاء الحجز ', 'Cancelled reservation ') + entry.code);
                                refresh();
                            }} checkoutProps={checkoutProps}
                            remaining={{ items: reservation.remaining_items, resumeFromId: reservation.resume_from_id }} />
                    </div>;

                    const names = [...new Set(reservation.items.map(item => medicineName(item).split(' · ')[0]))];
                    const quantity = reservation.items.reduce((total, item) => total + Number(item.quantity), 0);
                    return <div className="booking-entry" key={reservation.id} id={'pickup-' + reservation.id}>
                        <a className="customer-booking-card booking-summary" href={reservationDetailsUrl(reservation.id)}>
                            <PharmacyThumbnail src={reservation.pharmacy_photo_url} />
                            <span className="booking-pharmacy"><strong><bdi>{pharmacyName(reservation)}</bdi></strong>
                                <small><time dateTime={reservation.created_at}>{reservationDateTime.format(new Date(reservation.created_at))}</time></small>
                            </span>
                            <span className="customer-booking-status" data-status={reservation.status}>
                                {customerReservationStatuses[reservation.status] ?? reservation.status}
                                {reservation.status === 'completed' && ['cash_paid', 'card_paid'].includes(reservation.payment_status)
                                    && t(' · مدفوع', ' · Paid')}
                            </span>
                            {['pending', 'confirmed', 'completed'].includes(reservation.status) &&
                                <span className="booking-milestones" data-stage={reservation.status} aria-hidden="true">
                                    <span /><span /><span />
                                </span>}
                            <span className="customer-booking-medicines">{names.map((name, index) =>
                                <Fragment key={name}>{index > 0 && ' · '}<bdi>{name}</bdi></Fragment>)}</span>
                            <strong className="customer-booking-amount"><bdi>{reservationPrice(reservation.pricing?.currency, reservation.pricing?.total)}</bdi>
                                <small>{t('الكمية', 'Quantity')} · {number.format(quantity)}</small>
                            </strong>
                            <span className="booking-arrow"><CustomerIcon name="chevron" /></span>
                        </a>
                        {checkoutReturn?.id === String(reservation.id) && <PickupCheckout reservation={reservation} {...checkoutProps} />}
                    </div>;
                })}
        </section>
        {result && result.last_page > 1 && <PageControls className="customer-booking-actions booking-pages" label={t('صفحات الحجوزات', 'Reservation pages')} buttonClass="customer-booking-button"
            current={page} last={result.last_page} busy={busy} onPage={showPage}
            previous={t('السابق', 'Previous')} next={t('التالي', 'Next')}>
            {Array.from({ length: Math.min(5, result.last_page) }, (_, index) => {
                const target = Math.max(1, Math.min(page - 2, result.last_page - 4)) + index;
                return <button type="button" key={target} className="customer-booking-button"
                    aria-current={target === page ? 'page' : undefined} disabled={busy}
                    onClick={() => target !== page && showPage(target)}>{number.format(target)}</button>;
            })}
        </PageControls>}
        {drafts.length > 0 && <section className="customer-booking-drafts" aria-labelledby="reservation-drafts">
            <h2 id="reservation-drafts">{t('مسوّدات الحجز', 'Reservation drafts')}</h2>
            <div className="customer-bookings-list">{drafts.map(([pharmacy, draft]) =>
                <a key={pharmacy} className="customer-booking-card" href={reviewDraftUrl(pharmacy, draft, language)}>
                    <span><strong><bdi>{draft.name}</bdi></strong><small>{draft.items.map(item => item.name).filter(Boolean).join(' · ')}</small></span>
                    <span className="customer-booking-status">{t('مسوّدة · لم تُرسل', 'Draft · Not sent')}</span>
                </a>)}</div>
        </section>}
    </main>;
}

export default function MyReservations({ Details = LazyDetails }) {
    const [route] = useState(() => {
        const query = new URLSearchParams(location.search);
        const id = query.get('reservation');
        if (!/^[1-9]\d{0,18}$/.test(id ?? '')) return {};
        const outcome = query.get('checkout');
        if (query.get('page') === 'details') return { id, outcome };
        return ['returned', 'cancelled'].includes(outcome)
            ? { checkout: { id, outcome } }
            : { id };
    });

    return <>
        {route.id ? <Suspense fallback={<main className="customer-bookings"><Skeleton variant="detail" label={loading} /></main>}>
            <Details id={route.id} checkoutOutcome={route.outcome} />
        </Suspense> : <ReservationList checkoutReturn={route.checkout} />}
        <CustomerHomeFooter language={language} searchTarget={searchUrl} />
    </>;
}
