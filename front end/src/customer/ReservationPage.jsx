import { getCustomerAddress } from '../services/customerAddress';
import PageControls from '../components/PageControls';
import DraftStatus from '../components/DraftStatus.jsx';
import { forgetReview } from './useReviewPosition';
import { alreadyAnnounced, rememberReservationFeedback } from './reservationFeedback.js';
import Skeleton from '../components/Skeleton.jsx';
import MedicineSearchInput from './MedicineSearchInput';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { laravelSettings } from '../services/laravel';
import { AuthProvider, useAuth } from '../context/AuthContext';
import useReservationSubmission from './useReservationSubmission';
import { getCustomerReservation, getPharmacyReservationStock, quoteReservation } from '../services/reservations';
import { Icon, Notice } from '../admin/ui';
import '../admin/admin.css';
import './reservation.css';
import './prescription-scan.css';
import { searchPrescriptionPharmacies, uploadPickupDocuments } from '../services/prescriptions';
import Totals from './ReservationTotals.jsx';

import { historyCheckoutReturn } from './PickupCheckout';
import PickupDocumentFields from './PickupDocumentFields';
import { isReservationId, readReservationSelection } from './reservationSelection';
import { readReservationDrafts, saveReservationDraft } from './reservationDraft';
import ReservationDraftFeedback, { useReservationDraft } from './ReservationDraftFeedback';

import MedicineResults from './MedicineResults';
import CustomerSearchPage from './CustomerSearchPage';
import PharmacyAvatar from './PharmacyAvatar';
import { arabic, draftsCopy, displayPrice, language, reservationDetailsUrl } from './reservationLocale';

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
    const { submitReservation, duplicateDialog } = useReservationSubmission();
    const [startingQuery] = useState(() => new URLSearchParams(location.search));
    const resumeId = prescriptionPage ? startingQuery.get('continue_from') : null;
    const startingSearch = startingQuery.get('search')?.trim().slice(0, 150) ?? '';

    const cardSelection = !prescriptionPage ? readReservationSelection(startingQuery) : null;
    const medicineSearchPage = !prescriptionPage && !cardSelection;

    const persistedDraft = cardSelection && startingQuery.get('draft') === '1';
    const { user } = useAuth();
    const [results, setResults] = useState(null);
    const [localSearchPage, setLocalSearchPage] = useState(null);
    const [loadingSelection, setLoadingSelection] = useState(Boolean(cardSelection));
    const directScope = cardSelection && !persistedDraft ? '.direct.' + cardSelection.listing : '';
    const [restored, setRestored] = useState(false);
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
    const [otherMedicines, setOtherMedicines] = useState([]);
    const [usedPharmacyIds, setUsedPharmacyIds] = useState([]);
    const [continuedFromId, setContinuedFromId] = useState(null);
    const [continuationVersion, setContinuationVersion] = useState(null);
    const [reusePickupDocuments, setReusePickupDocuments] = useState(false);
    const [pickupDocumentId, setPickupDocumentId] = useState(null);
    const [loadingResume, setLoadingResume] = useState(Boolean(resumeId));
    const [review, setReview] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [key, setKey] = useState(newReservationKey);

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
                const line = Number(startingQuery.get('line') ?? 0);
                const item = remainder.items[line];
                if (!Number.isInteger(line) || !item) throw new Error(tr('الدواء المطلوب غير متاح.', 'Medicine unavailable.'));
                setOtherMedicines(remainder.items.filter((_, index) => index !== line));
                setPrescriptionDraft([item]);
                setUsedPharmacyIds(remainder.exclude_pharmacy_ids);
                setContinuedFromId(data.id);
                setContinuationVersion(remainder.version);
                setReusePickupDocuments(data.reusable_pickup_documents);

                if (remainder.requires_review) return;

                setConfirmedSearch([item]);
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
        const saved = readReservationDrafts(directScope)[cardSelection.pharmacy];
        if (directScope && saved) {
            setRestored(true);
            if (/^[a-f0-9]{32}$/.test(saved.requestKey)) setKey(saved.requestKey);
        }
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
            if (['reservation_match_changed', 'reservation_total_changed', 'reservation_stock_changed'].includes(exception.code)) setReview(null);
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
        if (continuedFromId) {
            setConfirmedSearch(items);
            updateCart([]);
            return;
        }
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
        const nextKey = newReservationKey();
        setError('');
        if (cardSelection) {
            const saved = readReservationDrafts(directScope)[cardSelection.pharmacy];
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
                saveReservationDraft(cardSelection.pharmacy, saved?.name || pharmacyName, [...items, ...missing], directScope, nextKey);
            } catch {
                setError(draftsCopy.saveError);
                if (persistedDraft) return;
            }
            setUnavailable(missing);
        }
        setCart(next);
        setRemainingItems(continuedFromId ? [...otherMedicines, ...remaining] : remaining);
        setReview(null);
        setKey(nextKey);
    }

    function readAnotherPrescription() {
        if (continuedFromId) return navigate('/read-prescription?lang=' + language);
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

    function showReservation({ id, status }) {
        const reservationSent = status === 'pending' && !alreadyAnnounced({ reservation_id: id, event: 'pending' });
        rememberReservationFeedback(id, 'pending');
        let draftSaveFailed = false;
        if (cardSelection) {
            try {
                saveReservationDraft(cardSelection.pharmacy, '', [], directScope);
                if (persistedDraft) forgetReview(cardSelection.pharmacy);
            }
            catch { draftSaveFailed = true; }
        }
        return navigate(reservationDetailsUrl(id), { replace: true, state: { reservationSent, draftSaveFailed } });
    }

    const pharmacy = cart[0]?.listing.pharmacy;
    const pharmacyName = (arabic ? pharmacy?.name_ar || pharmacy?.name_en : pharmacy?.name_en) ?? '';

    if (continuedFromId && confirmedSearch && !cart.length && user?.portal === 'customer') {
        return <CustomerSearchPage continuation={{
            items: confirmedSearch,
            excluded: usedPharmacyIds,

            onChoose(lines, remaining) {
                updateCart(lines, remaining);
                window.scrollTo({ top: 0, behavior: 'instant' });
            },
        }} />;
    }

    if (persistedDraft) return <main className="reservation-draft-page">
        {duplicateDialog}
        {user === undefined ? <Skeleton variant="detail" label={draftsCopy.loading} /> : user?.portal === 'customer' &&
            <Suspense fallback={<Skeleton variant="detail" label={draftsCopy.loading} />}>
                <ReservationDraftDialog submitReservation={submitReservation} pharmacyId={cardSelection.pharmacy} {...{ cart, unavailable, updateCart, loadingSelection, selectionUnavailable, error }}
                    onSent={showReservation} />
            </Suspense>}
    </main>;

    return <main className={'reservation-page' + (medicineSearchPage ? ' medicine-search-page' : '') + (prescriptionPage ? ' prescription-page' : '')
        + (cardSelection ? ' reservation-booking-page' : '')}>
        {duplicateDialog}
        {cardSelection ? <header className="reservation-booking-header">
            <div className="reservation-booking-nav">
                <a href={(!selectionUnavailable ? '/pharmacies/' + cardSelection.pharmacy : '/reserve') + '?lang=' + language}>
                    {!selectionUnavailable ? draftsCopy.back : draftsCopy.browse}
                </a>
                <a href={historyUrl}>{draftsCopy.history}</a>
            </div>
            <h1>{tr('حجز دواء', 'Reserve medicine')}</h1>
        </header> : !medicineSearchPage && <header>
            {!prescriptionPage && <a href="/" className="reservation-brand">Mawjood</a>}
            <h1>{prescriptionPage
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
            : <>
                {prescriptionPage && loadingResume && <Skeleton variant="detail" />}
                {prescriptionPage && !loadingResume && (!resumeId || continuedFromId) && !(continuedFromId && confirmedSearch) && <div className="prescription-workflow" hidden={Boolean(review)}>
                    <Suspense fallback={<Skeleton variant="detail" />}>
                        <PrescriptionReview busy={busy} canEdit={!cart.length} hasResults={prescriptionMatches !== null} initialMedicines={prescriptionDraft}
                            onSearch={searchReviewedPrescription} onClearResults={clearPrescriptionResults}
                            onReadAnotherPhoto={readAnotherPrescription} />
                        {!review && prescriptionMatches !== null && <PrescriptionPharmacyResults
                            matches={prescriptionMatches} page={matchPage} busy={busy}
                            onPage={(page, options) => searchReviewedPrescription(confirmedSearch, page, options)} onChoose={updateCart} />}
                    </Suspense>
                </div>}
                {restored && !loadingSelection && cart.length > 0 && <p role="status">{tr('استعدنا اختياراتك. راجع الكميات والأسعار قبل التأكيد.', 'Your selections were restored. Review quantities and prices before confirming.')}</p>}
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
                    {directScope && <DraftStatus language={language} slot={'booking.' + cardSelection.pharmacy + '.' + cardSelection.listing} />}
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
                                const response = await submitReservation({
                                    ...(review.pickup_documents_required && prescriptionId && { prescription_id: prescriptionId }),
                                    ...payload(), idempotency_key: key, expected_total: review.total, expected_currency: review.currency,
                                    ...(prescriptionPage && { remaining_items: remainingItems, continued_from_reservation_id: continuedFromId,
                                        ...(continuedFromId && { continuation_version: continuationVersion }), }),
                                });
                                if (response) showReservation(response.data);
                            });
                        } else {
                            if (directScope && !readReservationDrafts(directScope)[cardSelection.pharmacy]) {
                                updateCart(cart);
                            }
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
                                    onClick={() => updateCart([])}>{tr('تغيير الصيدلية', 'Clear pharmacy selection')}</button>}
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
                            <MedicineSearchInput language={language} inline smartDisabled={busy}
                                id="reservation-search-medicine" name="search" defaultValue={startingSearch} maxLength={cardSelection ? 100 : 150} required
                                onResult={term => {
                                    const input = document.getElementById('reservation-search-medicine');
                                    input.value = term;
                                    input.form.requestSubmit();
                                }} />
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
                    {localSearchPage?.last > 1 && <PageControls className="customer-list-pagination" label={tr('صفحات الأدوية', 'Medicine search pages')} buttonClass="button secondary"
                        current={localSearchPage.current} last={localSearchPage.last} busy={busy} onPage={target => findMedicine(localSearchPage.search, target)}
                        previous={tr('السابق', 'Previous')} next={tr('التالي', 'Next')}>
                        <span>{tr('صفحة', 'Page')} {localSearchPage.current} {tr('من', 'of')} {localSearchPage.last}</span>
                    </PageControls>}
                </section>}
            </>}
    </main>;
}

function ReservationApp({ mode, csrf, logout }) {
    const { user } = useAuth();
    const profilePage = mode === 'customer-profile-shell';
    const historyPage = mode === 'customer-reservation-history-shell';
    const [address, setAddress] = useState(undefined);
    const [addressError, setAddressError] = useState(false);
    useEffect(() => {
        if (!profilePage) return;
        const controller = new AbortController();
        getCustomerAddress(controller.signal).then(({ data }) => {
            if (!controller.signal.aborted) setAddress(data);
        }).catch(() => {
            if (!controller.signal.aborted) setAddressError(true);
        });
        return () => controller.abort();
    }, [profilePage]);

    useEffect(() => {
        if (mode === 'customer-search-shell' || user === undefined || user?.portal === 'customer') return;
        if (!document.querySelector('form[data-signing-out]')) window.location.replace('/login');
    }, [mode, user]);

    if (profilePage) return <main className="customer-profile-page">
        {user === undefined ? <Skeleton variant="detail" label={arabic ? 'جارٍ تحميل الملف الشخصي…' : 'Loading profile…'} />
            : user?.portal === 'customer' && <CustomerProfile user={user} csrf={csrf} logout={logout} address={address} addressError={addressError}
                onAddressSaved={data => { setAddress(data); setAddressError(false); }} />}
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

export default function Reservation({ mode, csrf, logout }) {
    if (mode === 'customer-booking-shell' || mode === 'customer-prescription-page') {
        const query = new URLSearchParams(location.search);
        const id = query.get('reservation');
        if (isReservationId(id)) {
            const savedReturn = historyCheckoutReturn(query);
            const outcome = query.get('checkout');
            const target = new URL(reservationDetailsUrl(id), location.origin);
            if (['returned', 'cancelled'].includes(outcome)) {
                target.searchParams.set('checkout', outcome);
                target.searchParams.set('page', 'details');
            }
            return <Navigate replace to={(savedReturn || target.pathname + target.search) + location.hash} />;
        }
    }
    return <AuthProvider checkSession={mode !== 'customer-search-shell'}>
        <Suspense fallback={<Skeleton variant="detail" label={draftsCopy.loading} />}>
            <ReservationApp mode={mode} csrf={csrf} logout={logout} />
        </Suspense>
    </AuthProvider>;
}
