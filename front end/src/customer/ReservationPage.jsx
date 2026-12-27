import { rememberCreatedReservation } from './createdReservation.js';
import { pageSizePreference } from '../components/pageSizePreference.js';
import { getCustomerAddress } from '../services/customerAddress';
import DraftStatus from '../components/DraftStatus.jsx';
import { forgetReview } from './useReviewPosition';
import { alreadyAnnounced, rememberReservationFeedback } from './reservationFeedback.js';
import Skeleton from '../components/Skeleton.jsx';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { AuthProvider, useAuth } from '../context/AuthContext';
import useReservationSubmission from './useReservationSubmission';
import { getCustomerReservation, getPharmacyReservationStock, quoteReservation } from '../services/reservations';
import { Icon, Notice } from '../admin/ui';
import '../admin/admin.css';
import './reservation.css';
import './prescription-scan.css';
import { searchPrescriptionPharmacies, uploadPickupDocuments } from '../services/prescriptions';
import { historyCheckoutReturn } from './PickupCheckout';
import { isReservationId, readReservationSelection } from './reservationSelection';
import { readReservationDrafts, saveReservationDraft } from './reservationDraft';
import ReservationDraftFeedback, { useReservationDraft } from './ReservationDraftFeedback';
import MedicineResults from './MedicineResults';
import CustomerSearchPage from './CustomerSearchPage';
import { arabic, draftsCopy, language, reservationDetailsUrl } from './reservationLocale';
import useRestoreCart from './useRestoreCart.js';
import ReservationItems from './ReservationItems.jsx';
import BookingSummary from './BookingSummary.jsx';
import ReservationExtras from './ReservationExtras.jsx';

const LazyHistory = lazy(() => import('./MyReservations'));
let preparedHistory;

async function prepareHistory() {
    if (preparedHistory) return;
    try {
        const [history, details] = await Promise.all([import('./MyReservations'), import('./CustomerReservationDetails.jsx')]);
        preparedHistory = { History: history.default, Details: details.default };
    } catch { /* Fall back to the normal lazy route if preloading failed. */ }
}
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

    useRestoreCart({ cardSelection, user, directScope, setRestored, setKey, persistedDraft,
        setLoadingSelection, setCart, setUnavailable, setSelectionUnavailable, setError });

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
                per_page: options.perPage ? preference.save(options.perPage) : matchPage?.per_page ?? preference.read(),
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

    function showReservation(reservation) {
        const { id, status } = reservation;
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
        const state = { reservationSent, draftSaveFailed };
        rememberCreatedReservation(state, user?.id, reservation);
        return navigate(reservationDetailsUrl(id), { replace: true, state });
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
                            // Warm the two lazy chunks while the customer reviews the total.
                            void prepareHistory();
                        }
                    }}>
                        <ReservationItems {...{ review, cart, prescriptionPage, busy, updateCart, tr, reusePickupDocuments,
                            pickupDocumentId }} />
                        <BookingSummary {...{ pharmacy, pharmacyName, review, busy, unavailable, tr, setReview }} />
                    </form>
                </section>}
                {cardSelection && !persistedDraft && !review && !loadingSelection && !selectionUnavailable && <ReservationExtras {...{ cardSelection, review, tr, findMedicine, busy, startingSearch, results, cart, updateCart,
                    localSearchPage }} />}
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

    const { History = LazyHistory, Details } = preparedHistory ?? {};
    if (historyPage) return <div className="customer-reservations-root">
        {user === undefined ? <Skeleton variant="detail" label={arabic ? 'جارٍ تحميل الحجوزات…' : 'Loading reservations…'} />
            : user?.portal === 'customer' && <History Details={Details} />}
    </div>;

    if (mode !== 'customer-search-shell' && user?.portal !== 'customer') {
        return <Skeleton variant="detail" label={draftsCopy.loading} />;
    }
    return <ReservationPage prescriptionPage={mode === 'customer-prescription-page'} />;
}

const preference = pageSizePreference('customer.prescription', [3, 6, 9, 12, 18, 24], 9);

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
