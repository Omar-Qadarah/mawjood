import Skeleton from '../components/Skeleton.jsx';
import SmartMedicineButton from './SmartMedicineButton.jsx';
import useLiveRead from '../hooks/useLiveRead.js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { laravelSettings } from '../services/laravel';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { refreshCheckout, startCheckout } from '../services/checkout';
import { attachPickupDocuments, createReservation, getCustomerReservation, getPharmacyReservationStock, getPickupCode, quoteReservation } from '../services/reservations';
import { Icon, Notice } from '../admin/ui';
import '../admin/admin.css';
import './reservation.css';
import './prescription-scan.css';
import { searchPrescriptionPharmacies, uploadPickupDocuments } from '../services/prescriptions';
import Totals from './ReservationTotals.jsx';

import { clearHistoryCheckout, historyCheckoutReturn, StripePaymentButton } from './PickupCheckout';
import PickupDocumentFields from './PickupDocumentFields';
import { readReservationSelection } from './reservationSelection';
import { readReservationDrafts, saveReservationDraft } from './reservationDraft';
import ReservationDraftFeedback, { useReservationDraft } from './ReservationDraftFeedback';
import ReservationPharmacyRating from './ReservationPharmacyRating';

import MedicineResults from './MedicineResults';
import PharmacyAvatar from './PharmacyAvatar';
import { arabic, draftsCopy, declineMessage, displayPrice, language, medicineName, reservationStatuses } from './reservationLocale';

const MyReservations = lazy(() => import('./MyReservations'));
const CustomerProfile = lazy(() => import('./CustomerProfile'));
const PrescriptionReview = lazy(() => import('./PrescriptionReview'));
const ReservationDraftDialog = lazy(() => import('./ReservationDraftDialog'));
const PrescriptionPharmacyResults = lazy(() => import('./PrescriptionPharmacyResults'));
const historyUrl = '/my-reservations?lang=' + language;
const tr = (ar, en) => arabic ? ar : en;

function newReservationKey() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

function ReservationPage({ prescriptionPage }) {
    const navigate = useNavigate();
    const [startingQuery] = useState(() => new URLSearchParams(location.search));
    const startingReservation = startingQuery.get('reservation');
    const resumeId = prescriptionPage ? startingQuery.get('continue_from') : null;
    const startingSearch = startingQuery.get('search')?.trim().slice(0, 150) ?? '';

    const cardSelection = !prescriptionPage && !startingReservation ? readReservationSelection(startingQuery) : null;
    const medicineSearchPage = !prescriptionPage && !startingReservation && !cardSelection;

    const persistedDraft = cardSelection && startingQuery.get('draft') === '1';
    const { user } = useAuth();
    const [results, setResults] = useState(null);
    const [localSearchPage, setLocalSearchPage] = useState(null);
    const [loadingSelection, setLoadingSelection] = useState(Boolean(cardSelection));
    const [selectionUnavailable, setSelectionUnavailable] = useState(false);
    const [prescriptionMatches, setPrescriptionMatches] = useState(null);
    const [confirmedSearch, setConfirmedSearch] = useState(null);
    const [matchPage, setMatchPage] = useState(null);
    const [cart, setCart] = useState([]);
    const checkoutRef = useRef(null);

    useEffect(() => {
        if (!prescriptionPage || !cart.length || !checkoutRef.current) return;
        checkoutRef.current.focus({ preventScroll: true });
        checkoutRef.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    }, [cart, prescriptionPage]);

    const [unavailable, setUnavailable] = useState([]);
    const searchDraft = useReservationDraft();
    const [remainingItems, setRemainingItems] = useState([]);
    const [prescriptionDraft, setPrescriptionDraft] = useState(null);
    const [usedPharmacyIds, setUsedPharmacyIds] = useState([]);
    const [continuedFromId, setContinuedFromId] = useState(null);
    const [continuationVersion, setContinuationVersion] = useState(null);
    const [reusePickupDocuments, setReusePickupDocuments] = useState(false);
    const [pickupDocumentId, setPickupDocumentId] = useState(null);
    const [loadingResume, setLoadingResume] = useState(Boolean(resumeId));
    const [review, setReview] = useState(null);
    const [reservation, setReservation] = useState(null);
    const [pickupCode, setPickupCode] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [key, setKey] = useState(newReservationKey);

    useLiveRead('reservations', user?.portal === 'customer' && !!reservation?.id && !busy, reservation?.id,
        signal => getCustomerReservation(reservation.id, signal), ({ data }) => setReservation(data));

    useEffect(() => {
        if (user?.portal !== 'customer' || !/^\d+$/.test(startingReservation ?? '')) return;
        let current = true;
        getCustomerReservation(startingReservation).then(async ({ data }) => {
            if (!current) return;
            setReservation(data);
            if (startingQuery.get('checkout') === 'returned' && data.stripe_sandbox?.can_refresh) {
                const payment = await refreshCheckout(startingReservation);
                if (current) setReservation({ ...data, stripe_sandbox: payment.data });
            }
        }).catch((exception) => { if (current) setError(exception.message); });
        return () => { current = false; };
    }, [user]);

    useEffect(() => {
        if (user?.portal !== 'customer' || !resumeId) return;
        const request = new AbortController();
        const resume = async () => {
            try {
                if (!/^\d+$/.test(resumeId)) throw new Error('This saved medicine search is unavailable.');
                const { data } = await getCustomerReservation(resumeId, request.signal);
                if (request.signal.aborted) return;
                const remainder = data.prescription_remainder;
                if (!remainder?.items.length) throw new Error('This saved medicine search is no longer available.');
                setPrescriptionDraft(remainder.items);
                setUsedPharmacyIds(remainder.exclude_pharmacy_ids);
                setContinuedFromId(data.id);
                setContinuationVersion(remainder.version);
                setReusePickupDocuments(data.reusable_pickup_documents);

                if (remainder.requires_review) return;

                const matches = await searchPrescriptionPharmacies({
                    items: remainder.items, page: 1, per_page: 9, exclude_pharmacy_ids: remainder.exclude_pharmacy_ids,
                }, request.signal);
                if (request.signal.aborted) return;
                setConfirmedSearch(remainder.items);
                setPrescriptionMatches(matches.data);
                setMatchPage(matches.meta);
            } catch (exception) {
                if (!request.signal.aborted) setError(exception.message);
            } finally {
                if (!request.signal.aborted) setLoadingResume(false);
            }
        };
        resume();
        return () => request.abort();
    }, [user]);

    useEffect(() => {
        if (!cardSelection || user?.portal !== 'customer') return;
        const request = new AbortController();
        const saved = persistedDraft ? readReservationDrafts()[cardSelection.pharmacy] : null;
        if (persistedDraft && !saved) {
            setLoadingSelection(false);
            return;
        }

        const loadStock = async () => {
            if (!saved) {
                const { data } = await getPharmacyReservationStock(cardSelection.pharmacy, { listing: cardSelection.listing }, request.signal);
                return data;
            }

            const data = [];
            for (let offset = 0; offset < saved.items.length; offset += 100) {
                const listingIds = saved.items.slice(offset, offset + 100).map(item => item.id);
                const batch = await getPharmacyReservationStock(cardSelection.pharmacy, { listing_ids: listingIds }, request.signal);
                data.push(...batch.data);
            }
            return data;
        };
        loadStock()
            .then(data => {
                if (request.signal.aborted) return;
                if (!saved) {
                    if (!data.length) throw new Error('This package is no longer available at the selected pharmacy.');
                    setCart([{ listing: data[0], quantity: 1 }]);
                    return;
                }

                const listings = new Map(data.map(listing => [String(listing.id), listing]));
                setCart(saved.items.filter(item => listings.has(String(item.id))).map(item => ({
                    listing: listings.get(String(item.id)), quantity: item.quantity,
                })));
                setUnavailable(saved.items.filter(item => !listings.has(String(item.id))));
            })
            .catch(exception => {
                if (request.signal.aborted) return;
                setSelectionUnavailable(true);
                setError(exception.message);
            })
            .finally(() => { if (!request.signal.aborted) setLoadingSelection(false); });
        return () => request.abort();
    }, [user]);

    const running = useRef(false);
    async function run(action) {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
        } catch (exception) {
            setError(exception.message);
        } finally {
            running.current = false;
            setBusy(false);
        }
    }

    function findMedicine(search, page = 1) {
        return run(async () => {
            const { data, meta } = await getPharmacyReservationStock(cardSelection.pharmacy, { search, page });
            setResults(data);
            setLocalSearchPage({ search, current: meta.current_page, last: meta.last_page });
        });
    }

    function clearPrescriptionResults() {
        setConfirmedSearch(null);
        setMatchPage(null);
        setPrescriptionMatches(null);
        setError('');
        updateCart([]);
    }

    function searchReviewedPrescription(items, page = 1, options = {}) {
        if (items !== confirmedSearch) {
            updateCart([]);
            setPrescriptionMatches(null);
            setMatchPage(null);
        }
        return run(async () => {
            const response = await searchPrescriptionPharmacies({
                items, page, language, exclude_pharmacy_ids: usedPharmacyIds,
                sort: options.sort ?? matchPage?.sort ?? 'availability',
                per_page: options.perPage ?? matchPage?.per_page ?? 9,
            });
            setConfirmedSearch(items);
            setPrescriptionMatches(response.data);
            setMatchPage(response.meta);
        });
    }

    function updateCart(next, remaining = [], missing = unavailable) {
        if (persistedDraft) {
            const saved = readReservationDrafts()[cardSelection.pharmacy];
            const items = next.map(({ listing, quantity }) => {
                const previous = saved?.items.find(item => String(item.id) === String(listing.id));
                const number = Number(quantity);
                return {
                    id: listing.id,
                    name: previous?.name ?? (arabic ? listing.medicine.name_ar || listing.medicine.name_en : listing.medicine.name_en),
                    quantity: Number.isInteger(number) && number > 0 && number <= Math.min(listing.available_quantity, 4294967295)
                        ? number : previous?.quantity ?? 1,
                };
            });
            try {
                saveReservationDraft(cardSelection.pharmacy, saved?.name, [...items, ...missing]);
            } catch {
                setError(draftsCopy.saveError);
                return;
            }
            setUnavailable(missing);
        }
        setCart(next);
        setRemainingItems(remaining);
        setReview(null);
        setKey(newReservationKey());
        setError('');
    }

    function readAnotherPrescription() {
        setPrescriptionDraft(null);
        setUsedPharmacyIds([]);
        setContinuedFromId(null);
        setContinuationVersion(null);
        setReusePickupDocuments(false);
        setPickupDocumentId(null);
        const url = new URL(window.location.href);
        url.searchParams.delete('continue_from');
        window.history.replaceState(window.history.state, '', url);
        clearPrescriptionResults();
    }

    function payload() {
        return {
            pharmacy_id: cart[0].listing.pharmacy.id,
            items: cart.map(({ listing, quantity }) => ({ inventory_item_id: listing.id, quantity: Number(quantity) })),
        };
    }

    function showReservation(data) {
        setReservation(data);
        const url = new URL(window.location.href);
        url.searchParams.set('reservation', data.id);
        url.searchParams.delete('continue_from');
        url.searchParams.delete('checkout');
        url.searchParams.delete('pharmacy');
        url.searchParams.delete('listing');
        url.searchParams.delete('draft');
        window.history.replaceState(window.history.state, '', url);
    }

    const dedicatedBooking = cardSelection || startingReservation || reservation;
    const pharmacy = cart[0]?.listing.pharmacy;
    const pharmacyName = (arabic ? pharmacy?.name_ar || pharmacy?.name_en : pharmacy?.name_en) ?? '';

    if (persistedDraft && !reservation) return <main className="reservation-draft-page">
        {user === undefined ? <Skeleton variant="detail" label={draftsCopy.loading} /> : user?.portal === 'customer' &&
            <Suspense fallback={<Skeleton variant="detail" label={draftsCopy.loading} />}>
                <ReservationDraftDialog pharmacyId={cardSelection.pharmacy} {...{ cart, unavailable, updateCart, loadingSelection, selectionUnavailable, error }}
                    onSent={data => {
                        try { saveReservationDraft(cardSelection.pharmacy, '', []); }
                        catch {
                            setError(draftsCopy.saveError);
                            showReservation(data);
                            return;
                        }
                        return navigate(historyUrl, { replace: true });
                    }} />
            </Suspense>}
    </main>;

    return <main className={'reservation-page' + (medicineSearchPage ? ' medicine-search-page' : '') + (prescriptionPage ? ' prescription-page' : '')
        + (dedicatedBooking ? ' reservation-booking-page' : '')}>
        {dedicatedBooking ? <header className="reservation-booking-header">
            <div className="reservation-booking-nav">
                <a href={(cardSelection && !selectionUnavailable && !reservation ? '/pharmacies/' + cardSelection.pharmacy : '/reserve') + '?lang=' + language}>
                    {cardSelection && !selectionUnavailable && !reservation ? draftsCopy.back : draftsCopy.browse}
                </a>
                <a href={historyUrl}>{draftsCopy.history}</a>
            </div>
            <h1>{reservation?.receipt ? (arabic ? 'إيصال الاستلام' : 'Pickup receipt') : reservation || startingReservation ? (arabic ? 'تفاصيل الحجز' : 'Reservation details') : persistedDraft ? draftsCopy.title : (arabic ? 'حجز دواء' : 'Reserve medicine')}</h1>
        </header> : !medicineSearchPage && <header>
            {!prescriptionPage && <a href="/" className="reservation-brand">Mawjood</a>}
            <h1>{prescriptionPage && !reservation
                ? (loadingResume || continuedFromId ? (arabic ? 'ابحث عن صيدليات' : 'Search pharmacies')
                    : (arabic ? 'قراءة الوصفة الطبية' : 'Read prescription'))
                : 'Reserve medicine'}</h1>
        </header>}
        <Notice error>{error}</Notice>
        {user === undefined && !medicineSearchPage ? <Skeleton variant="detail" label={arabic ? 'جارٍ التحميل…' : 'Loading…'} />
            : medicineSearchPage ? <div className="medicine-search-content">
                <MedicineResults startingSearch={startingSearch} busy={false} quantityFor={searchDraft.quantityFor} onAdd={searchDraft.add} />
                <ReservationDraftFeedback feedback={searchDraft.feedback} onDismiss={searchDraft.dismiss} />
            </div>
            : user?.portal !== 'customer' ? null
            : reservation ? <div className="reservation-booking-grid">
                <section className="panel reservation-panel reservation-booking-card">
                    <h2>{arabic ? 'الحجز' : 'Reservation'} <bdi>{reservation.code}</bdi></h2>
                    <span className={'status status-' + reservation.status}>{reservationStatuses[reservation.status] ?? reservation.status}</span>
                    <Notice>{declineMessage(reservation)}</Notice>
                    {reservation.receipt && <p><bdi>{reservation.code}</bdi> · {new Date(reservation.receipt.picked_up_at).toLocaleString(arabic ? 'ar-JO' : 'en', { timeZone: 'Asia/Amman' })}</p>}
                    {reservation.status === 'completed' && <ReservationPharmacyRating key={reservation.id} reservation={reservation} />}
                    <ul className="reservation-lines">{reservation.items.map(item => <li key={item.inventory_item_id}>
                        <span>{item.quantity} × <bdi>{medicineName(item)}</bdi></span>
                        <strong><bdi>{reservation.pricing?.currency ?? ''} {displayPrice(item.unit_price)}</bdi> {draftsCopy.each}</strong>
                    </li>)}</ul>
                    {reservation.stripe_sandbox?.paid && <p role="status">{arabic ? 'تمت محاكاة الدفع عبر Stripe. لم تُحوّل أي أموال.' : 'Stripe payment simulated. No money moved.'}</p>}
                    {reservation.stripe_sandbox?.can_start && <div className="reservation-sandbox">
                        <p>{arabic ? 'ادفع عند الاستلام أو استخدم محاكاة Stripe بالدولار الأمريكي دون خصم فعلي.' : 'Pay at pickup or simulate a Stripe payment in USD. No money will be charged.'}</p>
                        <StripePaymentButton amount={reservation.stripe_sandbox.amount_usd} code={reservation.code} busy={busy}
                            onClick={() => run(async () => {
                                clearHistoryCheckout(reservation.id);
                                const { data } = await startCheckout(reservation.id);
                                if (data.url) window.location.assign(data.url);
                                else showReservation((await getCustomerReservation(reservation.id)).data);
                            })} />
                    </div>}
                    {reservation.stripe_sandbox?.can_refresh && <button className="button secondary" disabled={busy}
                        onClick={() => run(async () => {
                            const { data } = await refreshCheckout(reservation.id);
                            setReservation({ ...reservation, stripe_sandbox: data });
                        })}>{arabic ? 'تحقّق من حالة الدفع' : 'Check payment status'}</button>}
                    {['pending', 'confirmed'].includes(reservation.status) && reservation.pickup_documents_required && (
                        reservation.pickup_documents_uploaded
                            ? <p>{arabic ? 'أحضر أصل هوية المستلم والوصفة الطبية عند استلام الدواء.' : 'Bring the original pickup person’s ID and prescription when collecting your medicine.'}</p>
                            : <form onSubmit={event => {
                                event.preventDefault();
                                const files = new FormData(event.currentTarget);
                                run(async () => {
                                    const { data: documents } = await uploadPickupDocuments(files);
                                    const { data } = await attachPickupDocuments(reservation.id, documents.id);
                                    setReservation(data);
                                });
                            }}>
                                <PickupDocumentFields busy={busy} />
                                <button className="button primary" disabled={busy}>{arabic ? 'حفظ مستندات الاستلام' : 'Save pickup documents'}</button>
                            </form>
                    )}
                    {reservation.status === 'confirmed' && reservation.pickup_code_state === 'awaiting_payment'
                        && <p>{arabic ? 'يظهر رمز الاستلام بعد تأكيد الدفع بالبطاقة.' : 'The pickup code appears after card payment is confirmed.'}</p>}
                    {reservation.status === 'confirmed' && reservation.pickup_code_state !== 'awaiting_payment' && (pickupCode ? <p role="status">{arabic ? 'رمز الاستلام' : 'Pickup code'} <strong><bdi>{pickupCode}</bdi></strong></p>
                        : <button className="button primary" disabled={busy} onClick={() => run(async () => {
                            const { data } = await getPickupCode(reservation.id, undefined, reservation.pickup_code_state === 'choose');
                            setPickupCode(data.pickup_code);
                        })}>{reservation.pickup_code_state === 'choose'
                            ? (arabic ? 'اختيار الدفع نقدًا' : 'Choose cash at pickup')
                            : (arabic ? 'عرض رمز الاستلام' : 'Show pickup code')}</button>)}
                    {['pending', 'confirmed'].includes(reservation.status) && <button className="button secondary" disabled={busy}
                        onClick={() => run(async () => showReservation((await getCustomerReservation(reservation.id)).data))}>{arabic ? 'تحديث الحالة' : 'Refresh status'}</button>}
                    {reservation.prescription_remainder?.items.length > 0
                        && <section className="reservation-remaining" aria-labelledby="remaining-medicines">
                            <h3 id="remaining-medicines">{arabic ? 'الأدوية المتبقية' : 'Medicines still needed'}</h3>
                            <ul className="reservation-lines">{reservation.prescription_remainder.items.map(item => <li key={JSON.stringify([item.name, item.strength])}>
                                <span>{[item.name, item.strength].filter(Boolean).join(' · ')}</span>
                                <strong>{item.quantity} {arabic ? 'عبوة' : item.quantity === 1 ? 'package' : 'packages'}</strong>
                            </li>)}</ul>
                            <a className="button primary" href={'/read-prescription?continue_from=' + reservation.id + '&lang=' + language}>
                                {['cancelled', 'expired'].includes(reservation.status) ? (arabic ? 'البحث عن الصيدليات مجددًا' : 'Search pharmacies again') : (arabic ? 'البحث عن صيدلية أخرى' : 'Search another pharmacy')}
                            </a>
                        </section>}
                    <a className="text-button" href={'/reserve?lang=' + language}>{arabic ? 'حجز جديد' : 'New reservation'}</a>
                </section>
                {(reservation.receipt || (['pending', 'confirmed'].includes(reservation.status) && reservation.pricing))
                    && <aside className="panel reservation-panel reservation-booking-card reservation-booking-summary">
                        <h2>{reservation.receipt ? (arabic ? 'ملخص الإيصال' : 'Receipt summary') : (arabic ? 'ملخص السعر' : 'Price summary')}</h2>
                        <Totals pricing={reservation.receipt ?? reservation.pricing} pickedUp={Boolean(reservation.receipt)}
                            sandboxPaid={reservation.stripe_sandbox?.paid} />
                    </aside>}
            </div>
            : <>
                {prescriptionPage && loadingResume && <Skeleton variant="detail" />}
                {prescriptionPage && !loadingResume && <div className="prescription-workflow" hidden={Boolean(review)}>
                    <Suspense fallback={<Skeleton variant="detail" />}>
                        <PrescriptionReview busy={busy} initialMedicines={prescriptionDraft}
                            onSearch={searchReviewedPrescription} onClearResults={clearPrescriptionResults}
                            onReadAnotherPhoto={readAnotherPrescription} />
                        {!review && prescriptionMatches !== null && <PrescriptionPharmacyResults
                            matches={prescriptionMatches} page={matchPage} busy={busy}
                            onPage={(page, options) => searchReviewedPrescription(confirmedSearch, page, options)} onChoose={updateCart} />}
                    </Suspense>
                </div>}
                {loadingSelection && <Skeleton variant="detail" label={draftsCopy.loading} />}
                {unavailable.length > 0 && <section className="panel reservation-panel reservation-booking-card reservation-draft-unavailable"
                    aria-labelledby="draft-unavailable">
                    <h2 id="draft-unavailable">{draftsCopy.unavailable}</h2>
                    <p>{draftsCopy.removeToSend}</p>
                    <ul className="reservation-lines">{unavailable.map(item => <li key={item.id}>
                        <span><bdi>{item.name || item.id}</bdi></span>
                        <button className="button secondary destructive-action" type="button" disabled={busy}
                            aria-label={draftsCopy.remove + ' · ' + (item.name || item.id)}
                            onClick={() => updateCart(cart, [], unavailable.filter(line => line.id !== item.id))}>
                            <Icon name="delete" /><span>{draftsCopy.remove}</span>
                        </button>
                    </li>)}</ul>
                </section>}
                {cart.length > 0 && <section ref={checkoutRef} tabIndex={-1} className="reservation-checkout" aria-labelledby="reservation-checkout-title">
                    <ol className="reservation-booking-steps" aria-label={draftsCopy.progress}>
                        <li aria-current={!review ? 'step' : undefined}><span>1</span> {draftsCopy.choose}</li>
                        <li aria-current={review ? 'step' : undefined}><span>2</span> {draftsCopy.review}</li>
                    </ol>
                    <form className="reservation-booking-grid" onSubmit={(event) => {
                        event.preventDefault();
                        if (busy || unavailable.length) return;
                        if (review) {
                            const files = new FormData(event.currentTarget);
                            run(async () => {
                                let prescriptionId = pickupDocumentId;
                                if (review.pickup_documents_required && !reusePickupDocuments && !prescriptionId) {
                                    const { data: documents } = await uploadPickupDocuments(files);
                                    prescriptionId = documents.id;
                                    setPickupDocumentId(prescriptionId);
                                }
                                const { data } = await createReservation({
                                    ...(review.pickup_documents_required && prescriptionId && { prescription_id: prescriptionId }),
                                    ...payload(), idempotency_key: key, expected_total: review.total, expected_currency: review.currency,
                                    ...(prescriptionPage && { remaining_items: remainingItems, continued_from_reservation_id: continuedFromId,
                                        ...(continuedFromId && { continuation_version: continuationVersion }), }),
                                });
                                showReservation(data);
                            });
                        } else {
                            run(async () => setReview((await quoteReservation(payload())).data));
                        }
                    }}>
                        <div className="reservation-booking-content">
                            <section className="panel reservation-panel reservation-booking-card">
                                <h2 id="reservation-checkout-title">{review ? draftsCopy.reviewMedicines : draftsCopy.yourMedicines}</h2>
                                {cart.some(line => line.partial) && <p>This partial reservation includes only the medicines and quantities shown below.</p>}
                                <ul className="reservation-lines reservation-booking-items">{cart.map(({ listing, quantity }, index) => {
                                    const name = arabic ? listing.medicine.name_ar || listing.medicine.name_en : listing.medicine.name_en;
                                    return <li key={listing.id}>
                                        <div className="reservation-booking-product">
                                            <img width="64" height="64" alt="" src={listing.medicine.photo_url || laravelSettings.packageImage} />
                                            <div>
                                                <strong><bdi>{name}</bdi></strong>
                                                <small className="table-secondary">
                                                    {[listing.medicine.strength_text, listing.medicine.dosage_form,
                                                        listing.medicine.pack_size && listing.medicine.pack_unit
                                                        && Number(listing.medicine.pack_size) + ' ' + listing.medicine.pack_unit].filter(Boolean).join(' · ')}
                                                </small>
                                                <small className="table-secondary"><bdi>{listing.currency} {displayPrice(listing.selling_price)}</bdi> {draftsCopy.each}</small>
                                            </div>
                                        </div>
                                        <div className="reservation-line-controls">
                                            {(review || prescriptionPage) ? <span className="reservation-line-quantity-readonly">{draftsCopy.quantity} {quantity}</span> : <>
                                                <input className="reservation-line-quantity" type="number" min="1" max={listing.available_quantity}
                                                    aria-label={draftsCopy.quantity + ' · ' + name} required value={quantity}
                                                    disabled={busy} onChange={(event) => updateCart(cart.map((line, i) => i === index
                                                        ? { ...line, quantity: event.target.value } : line))} />
                                                <button className="button secondary destructive-action reservation-line-remove" type="button" disabled={busy}
                                                    title={draftsCopy.remove} aria-label={draftsCopy.remove + ' · ' + name}
                                                    onClick={() => updateCart(cart.filter((_, i) => i !== index))}><Icon name="delete" /></button>
                                            </>}
                                            <strong className="reservation-line-total">
                                                <span className="sr-only">{draftsCopy.lineTotal} · </span>
                                                <bdi>{listing.currency} {displayPrice(listing.selling_price, quantity)}</bdi>
                                            </strong>
                                        </div>
                                    </li>;
                                })}</ul>
                                {prescriptionPage && !review && <button className="button secondary" type="button" disabled={busy}
                                    onClick={() => updateCart([])}>Clear pharmacy selection</button>}
                            </section>
                            {review?.pickup_documents_required && <section className="panel reservation-panel reservation-booking-card">
                                {reusePickupDocuments || pickupDocumentId
                                    ? <>
                                        <h2>{arabic ? 'مستندات الاستلام' : 'Pickup documents'}</h2>
                                        <p>{arabic ? 'مستندات الاستلام جاهزة. أحضر الأصلين عند استلام الحجز.' : 'Pickup documents are ready. Bring both originals when you collect the reservation.'}</p>
                                    </>
                                    : <PickupDocumentFields busy={busy} />}
                            </section>}
                        </div>
                        <aside className="panel reservation-panel reservation-booking-card reservation-booking-summary">
                            <div className="reservation-summary-content">
                                <h2>{draftsCopy.summary}</h2>
                                <a className="reservation-booking-location" href={'/pharmacies/' + pharmacy.id + '?lang=' + language}>
                                    <PharmacyAvatar key={pharmacy.id} name={pharmacyName} photo={pharmacy.photo_url} />
                                    <span className="reservation-location-details">
                                        <span className="table-secondary">{draftsCopy.pickup}</span>
                                        <strong><bdi>{pharmacyName}</bdi></strong>
                                        {(pharmacy.address || pharmacy.city) && <span className="reservation-location-address"><bdi>{pharmacy.address || pharmacy.city}</bdi></span>}
                                    </span>
                                    <Icon name="arrow" size={16} />
                                </a>
                                {review ? <Totals pricing={review} /> : <p>{draftsCopy.reviewTotal}</p>}
                                <p>{draftsCopy.pay}</p>
                                <button className="button primary" disabled={busy || unavailable.length > 0}>
                                    {review ? tr('تأكيد الحجز', 'Confirm reservation') : draftsCopy.total}
                                </button>
                                {review && <button className="button secondary" type="button" disabled={busy}
                                    onClick={() => setReview(null)}>{draftsCopy.backToItems}</button>}
                            </div>
                        </aside>
                    </form>
                </section>}
                {cardSelection && !persistedDraft && !review && !loadingSelection && !selectionUnavailable && <section className="panel reservation-panel reservation-booking-card reservation-add-medicine">
                    <h2>{tr('ابحث عن دواء آخر في هذه الصيدلية', 'Find another medicine at this pharmacy')}</h2>
                    <form className="reservation-search" onSubmit={(event) => {
                        event.preventDefault();
                        const search = new FormData(event.currentTarget).get('search').trim();
                        if (search) findMedicine(search);
                    }}>
                        <div className="smart-medicine-stacked">
                            <label htmlFor="reservation-search-medicine">{tr('اسم الدواء', 'Medicine name')}</label>
                            <div className="smart-medicine-query smart-medicine-inline">
                                <input id="reservation-search-medicine" name="search" type="search" defaultValue={startingSearch} maxLength={cardSelection ? 100 : 150} required />
                                <SmartMedicineButton language={language} disabled={busy} onResult={term => {
                                    const input = document.getElementById('reservation-search-medicine');
                                    input.value = term;
                                    input.form.requestSubmit();
                                }} />
                            </div>
                        </div>
                        <button className="button primary" disabled={busy || review !== null}>{tr('بحث', 'Search')}</button>
                    </form>
                    {results?.length === 0 && <p>{tr('لا توجد عبوات متوفرة.', 'No available packages found.')}</p>}
                    <ul className="reservation-lines">{results?.map(listing => <li key={listing.id}>
                        <span><strong>{tr(listing.medicine.name_ar || listing.medicine.name_en, listing.medicine.name_en)}</strong> · {tr(listing.pharmacy.name_ar || listing.pharmacy.name_en, listing.pharmacy.name_en)}
                            <small className="table-secondary"><bdi>{listing.currency} {displayPrice(listing.selling_price)}</bdi> {draftsCopy.each}</small></span>
                        <button className="button secondary" disabled={busy || review !== null || cart.some(line => line.listing.id === listing.id)
                            || (cart.length > 0 && cart[0].listing.pharmacy.id !== listing.pharmacy.id)}
                            onClick={() => updateCart([...cart, { listing, quantity: 1 }])}>{tr('إضافة', 'Add')}</button>
                    </li>)}</ul>
                    {localSearchPage?.last > 1 && <nav className="customer-list-pagination" aria-label="Medicine search pages">
                        <button className="button secondary" type="button" disabled={busy || localSearchPage.current === 1}
                            onClick={() => findMedicine(localSearchPage.search, localSearchPage.current - 1)}>Previous</button>
                        <span>Page {localSearchPage.current} of {localSearchPage.last}</span>
                        <button className="button secondary" type="button" disabled={busy || localSearchPage.current >= localSearchPage.last}
                            onClick={() => findMedicine(localSearchPage.search, localSearchPage.current + 1)}>Next</button>
                    </nav>}
                </section>}
            </>}
    </main>;
}

function ReservationApp({ mode }) {
    const { user } = useAuth();
    const profilePage = mode === 'customer-profile-shell';
    const historyPage = mode === 'customer-reservation-history-shell';

    useEffect(() => {
        if (mode === 'customer-search-shell' || user === undefined || user?.portal === 'customer') return;
        if (!document.querySelector('form[data-signing-out]')) window.location.replace('/login');
    }, [mode, user]);

    if (profilePage) return <main className="customer-profile-page">
        {user === undefined ? <Skeleton variant="detail" label={arabic ? 'جارٍ تحميل الملف الشخصي…' : 'Loading profile…'} />
            : user?.portal === 'customer' && <CustomerProfile user={user} />}
    </main>;

    if (historyPage) return <div className="customer-reservations-root">
        {user === undefined ? <Skeleton variant="detail" label={arabic ? 'جارٍ تحميل الحجوزات…' : 'Loading reservations…'} />
            : user?.portal === 'customer' && <MyReservations />}
    </div>;

    if (mode !== 'customer-search-shell' && user?.portal !== 'customer') {
        return <Skeleton variant="detail" label={draftsCopy.loading} />;
    }
    return <ReservationPage prescriptionPage={mode === 'customer-prescription-page'} />;
}

export default function Reservation({ mode }) {
    const historyReturn = mode === 'customer-booking-shell' && historyCheckoutReturn(new URLSearchParams(location.search));
    if (historyReturn) return <Navigate replace to={historyReturn} />;
    return <AuthProvider checkSession={mode !== 'customer-search-shell'}>
        <Suspense fallback={<Skeleton variant="detail" label={draftsCopy.loading} />}>
            <ReservationApp mode={mode} />
        </Suspense>
    </AuthProvider>;
}
