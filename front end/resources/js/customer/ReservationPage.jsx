import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { refreshCheckout, startCheckout } from '../services/checkout';
import { attachPickupDocuments, createReservation, getCustomerReservation, getPharmacyReservationStock, getPickupCode, quoteReservation } from '../services/reservations';
import { Field, Notice, Status } from '../admin/ui';
import '../admin/admin.css';
import './reservation.css';
import './prescription-scan.css';
import { searchPrescriptionPharmacies, uploadPickupDocuments } from '../services/prescriptions';
import MyReservations from './MyReservations';
import { clearHistoryCheckout, historyCheckoutReturn } from './PickupCheckout';
import PickupDocumentFields from './PickupDocumentFields';
import { readReservationSelection, reservationSelectionUrl } from './reservationSelection';
import CustomerProfile from './CustomerProfile';
import MedicineResults from './MedicineResults';

const PrescriptionReview = lazy(() => import('./PrescriptionReview'));
const PrescriptionPharmacyResults = lazy(() => import('./PrescriptionPharmacyResults'));
const prescriptionPage = window.location.pathname.endsWith('/read-prescription');
const arabic = document.documentElement.lang === 'ar';
const root = document.querySelector('#mawjood-reserve');
const historyPage = window.location.pathname.endsWith('/my-reservations');
const profilePage = window.location.pathname.endsWith('/my-profile');
const startingQuery = new URLSearchParams(window.location.search);
const startingReservation = startingQuery.get('reservation');
const resumeId = prescriptionPage ? startingQuery.get('continue_from') : null;
const startingSearch = startingQuery.get('search')?.trim().slice(0, 150) ?? '';

const cardSelection = !historyPage && !prescriptionPage && !startingReservation ? readReservationSelection(startingQuery) : null;
const medicineSearchPage = !profilePage && !historyPage && !prescriptionPage && !startingReservation && !cardSelection;

function Totals({ pricing, pickedUp = false, sandboxPaid = false }) {
    return <dl className="reservation-totals">
        <div><dt>Products subtotal</dt><dd>{pricing.subtotal} {pricing.currency}</dd></div>
        <div><dt>Mawjood service fee (5%)</dt><dd>{pricing.service_fee} {pricing.currency}</dd></div>
        <div><dt>{pickedUp ? 'Receipt total' : sandboxPaid ? 'Reservation total' : 'Total due at pickup'}</dt><dd>{pricing.total} {pricing.currency}</dd></div>
    </dl>;
}

function ReservationPage() {
    const { user } = useAuth();
    useEffect(() => {
        if (!medicineSearchPage && user !== undefined && user?.portal !== 'customer') window.location.replace('/login');
    }, [user]);
    const [results, setResults] = useState(null);
    const [localSearchPage, setLocalSearchPage] = useState(null);
    const [loadingSelection, setLoadingSelection] = useState(Boolean(cardSelection));
    const [selectionUnavailable, setSelectionUnavailable] = useState(false);
    const [prescriptionMatches, setPrescriptionMatches] = useState(null);
    const [confirmedSearch, setConfirmedSearch] = useState(null);
    const [matchPage, setMatchPage] = useState(null);
    const [cart, setCart] = useState([]);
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
    const [key, setKey] = useState(() => crypto.randomUUID());

    useEffect(() => {
        if (historyPage || user?.portal !== 'customer' || !/^\d+$/.test(startingReservation ?? '')) return;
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
                    items: remainder.items, page: 1, exclude_pharmacy_ids: remainder.exclude_pharmacy_ids,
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
        getPharmacyReservationStock(cardSelection.pharmacy, { listing: cardSelection.listing }, request.signal)
            .then(({ data: [listing] }) => {
                if (request.signal.aborted) return;
                if (!listing) throw new Error('This package is no longer available at the selected pharmacy.');
                setCart([{ listing, quantity: 1 }]);
            })
            .catch(exception => {
                if (request.signal.aborted) return;
                setSelectionUnavailable(true);
                setError(exception.message);
            })
            .finally(() => { if (!request.signal.aborted) setLoadingSelection(false); });
        return () => request.abort();
    }, [user]);

    async function run(action) {
        setBusy(true);
        setError('');
        try {
            await action();
        } catch (exception) {
            setError(exception.message);
        } finally {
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

    function searchReviewedPrescription(items, page = 1) {
        if (items !== confirmedSearch) updateCart([]);
        setPrescriptionMatches(null);
        setMatchPage(null);
        return run(async () => {
            const response = await searchPrescriptionPharmacies({ items, page, exclude_pharmacy_ids: usedPharmacyIds });
            setConfirmedSearch(items);
            setPrescriptionMatches(response.data);
            setMatchPage(response.meta);
        });
    }

    function updateCart(next, remaining = []) {
        setCart(next);
        setRemainingItems(remaining);
        setReview(null);
        setKey(crypto.randomUUID());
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
        window.history.replaceState(null, '', url);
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
        window.history.replaceState(null, '', url);
    }

    if (profilePage) return <main className="customer-profile-page">
        {user === undefined ? <p role="status">{arabic ? 'جارٍ تحميل الملف الشخصي…' : 'Loading profile…'}</p>
            : user?.portal === 'customer' && <CustomerProfile user={user} />}
    </main>;

    if (historyPage) return <main className="reservation-page reservation-booking-page reservation-history-page">
        {user === undefined ? <p role="status">{arabic ? 'جارٍ تحميل الحجوزات…' : 'Loading reservations…'}</p>
            : user?.portal === 'customer' && <MyReservations />}
    </main>;

    const dedicatedBooking = cardSelection || startingReservation || reservation;
    const pharmacy = cart[0]?.listing.pharmacy;

    return <main className={'reservation-page' + (medicineSearchPage ? ' medicine-search-page' : '') + (prescriptionPage ? ' prescription-page' : '')
        + (dedicatedBooking ? ' reservation-booking-page' : '')}>
        {dedicatedBooking ? <header className="reservation-booking-header">
            <div className="reservation-booking-nav">
                <a href={cardSelection && !selectionUnavailable && !reservation ? '/pharmacies/' + cardSelection.pharmacy : '/reserve'}>
                    {cardSelection && !selectionUnavailable && !reservation ? 'Back to pharmacy' : 'Browse medicines'}
                </a>
                <a href="/my-reservations">My reservations</a>
            </div>
            <h1>{reservation?.receipt ? 'Pickup receipt' : reservation || startingReservation ? 'Reservation details' : 'Reserve medicine'}</h1>
        </header> : !medicineSearchPage && <header>
            {!prescriptionPage && <a href="/" className="reservation-brand">Mawjood</a>}
            <h1>{prescriptionPage && !reservation
                ? (loadingResume || continuedFromId ? (arabic ? 'ابحث عن صيدليات' : 'Search pharmacies')
                    : (arabic ? 'قراءة الوصفة الطبية' : 'Read prescription'))
                : 'Reserve medicine'}</h1>
        </header>}
        <Notice error>{error}</Notice>
        {user === undefined ? <p role="status">Loading…</p>
            : medicineSearchPage && user?.portal !== 'customer' ? <div className="medicine-search-content">
                <MedicineResults
                    startingSearch={startingSearch} busy={false} cart={[]}
                    onAdd={listing => window.location.assign(reservationSelectionUrl({ pharmacy: listing.pharmacy.id, listing: listing.id }))} />
            </div>
            : user?.portal !== 'customer' ? null
            : reservation ? <div className="reservation-booking-grid">
                <section className="panel reservation-panel reservation-booking-card">
                    <h2>Reservation {reservation.code}</h2>
                    <Status status={reservation.status} />
                    <Notice>{reservation.decline_message}</Notice>
                    {reservation.receipt && <p>Reservation {reservation.code} · {new Date(reservation.receipt.picked_up_at).toLocaleString()}</p>}
                    <ul className="reservation-lines">{reservation.items.map(item => <li key={item.inventory_item_id}>
                        <span>{item.quantity} × {item.medicine_name_snapshot}</span>
                        <strong>{item.unit_price} {reservation.pricing?.currency ?? ''} each</strong>
                    </li>)}</ul>
                    {reservation.stripe_sandbox?.paid && <p role="status">Stripe sandbox payment verified. No money moved.</p>}
                    {reservation.stripe_sandbox?.can_start && <div className="reservation-sandbox">
                        <p>Pay at pickup or try Stripe with test card details. Sandbox charges are simulated in USD.</p>
                        <button className="button secondary" disabled={busy} onClick={() => run(async () => {
                            clearHistoryCheckout(reservation.id);
                            const { data } = await startCheckout(reservation.id);
                            if (data.url) window.location.assign(data.url);
                            else showReservation((await getCustomerReservation(reservation.id)).data);
                        })}>Try Stripe test checkout · USD {reservation.stripe_sandbox.amount_usd}</button>
                    </div>}
                    {reservation.stripe_sandbox?.can_refresh && <button className="button secondary" disabled={busy}
                        onClick={() => run(async () => {
                            const { data } = await refreshCheckout(reservation.id);
                            setReservation({ ...reservation, stripe_sandbox: data });
                        })}>Check sandbox payment status</button>}
                    {['pending', 'confirmed'].includes(reservation.status) && reservation.pickup_documents_required && (
                        reservation.pickup_documents_uploaded
                            ? <p>Bring the original pickup person’s ID and prescription when collecting your medicine.</p>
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
                                <button className="button primary" disabled={busy}>Save pickup documents</button>
                            </form>
                    )}
                    {reservation.status === 'confirmed' && (pickupCode ? <p role="status">Pickup code <strong>{pickupCode}</strong></p>
                        : <button className="button primary" disabled={busy} onClick={() => run(async () => {
                            const { data } = await getPickupCode(reservation.id);
                            setPickupCode(data.pickup_code);
                        })}>Show pickup code</button>)}
                    {['pending', 'confirmed'].includes(reservation.status) && <button className="button secondary" disabled={busy}
                        onClick={() => run(async () => showReservation((await getCustomerReservation(reservation.id)).data))}>Refresh status</button>}
                    {reservation.prescription_remainder?.items.length > 0
                        && <section className="reservation-remaining" aria-labelledby="remaining-medicines">
                            <h3 id="remaining-medicines">Medicines still needed</h3>
                            <ul className="reservation-lines">{reservation.prescription_remainder.items.map(item => <li key={JSON.stringify([item.name, item.strength])}>
                                <span>{[item.name, item.strength].filter(Boolean).join(' · ')}</span>
                                <strong>{item.quantity} {item.quantity === 1 ? 'package' : 'packages'}</strong>
                            </li>)}</ul>
                            <a className="button primary" href={'/read-prescription?continue_from=' + reservation.id}>
                                {['cancelled', 'expired'].includes(reservation.status) ? 'Search pharmacies again' : 'Search another pharmacy'}
                            </a>
                        </section>}
                    <a className="text-button" href="/reserve">New reservation</a>
                </section>
                {(reservation.receipt || (['pending', 'confirmed'].includes(reservation.status) && reservation.pricing))
                    && <aside className="panel reservation-panel reservation-booking-card reservation-booking-summary">
                        <h2>{reservation.receipt ? 'Receipt summary' : 'Price summary'}</h2>
                        <Totals pricing={reservation.receipt ?? reservation.pricing} pickedUp={Boolean(reservation.receipt)}
                            sandboxPaid={reservation.stripe_sandbox?.paid} />
                    </aside>}
            </div>
            : <>
                {prescriptionPage && loadingResume && <p role="status">Loading your saved medicine search…</p>}
                {prescriptionPage && !loadingResume && <div className="prescription-workflow" hidden={Boolean(review)}>
                    <Suspense fallback={<p role="status">Loading prescription reader…</p>}>
                        <PrescriptionReview busy={busy} initialMedicines={prescriptionDraft}
                            onSearch={searchReviewedPrescription} onClearResults={clearPrescriptionResults}
                            onReadAnotherPhoto={readAnotherPrescription} />
                        {!review && prescriptionMatches !== null && <PrescriptionPharmacyResults
                            matches={prescriptionMatches} page={matchPage} busy={busy}
                            onPage={page => searchReviewedPrescription(confirmedSearch, page)} onChoose={updateCart} />}
                    </Suspense>
                </div>}
                {loadingSelection && <p role="status">Checking pickup availability…</p>}
                {medicineSearchPage && <div className="medicine-search-content" hidden={Boolean(review)}>
                    <MedicineResults startingSearch={startingSearch} busy={busy} cart={cart}
                        onAdd={listing => updateCart([...cart, { listing, quantity: 1 }])} />
                </div>}
                {cart.length > 0 && <section className="reservation-checkout" aria-labelledby="reservation-checkout-title">
                    <ol className="reservation-booking-steps" aria-label="Reservation progress">
                        <li aria-current={!review ? 'step' : undefined}><span>1</span> Choose medicines</li>
                        <li aria-current={review ? 'step' : undefined}><span>2</span> Review and confirm</li>
                    </ol>
                    <form className="reservation-booking-grid" onSubmit={(event) => {
                        event.preventDefault();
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
                                <h2 id="reservation-checkout-title">{review ? 'Review your medicines' : 'Your medicines'}</h2>
                                {cart.some(line => line.partial) && <p>This partial reservation includes only the medicines and quantities shown below.</p>}
                                <ul className="reservation-lines reservation-booking-items">{cart.map(({ listing, quantity }, index) => <li key={listing.id}>
                                    <div className="reservation-booking-product">
                                        <img width="64" height="64" alt="" src={listing.medicine.photo_url || root.dataset.packageImage} />
                                        <div>
                                            <strong>{listing.medicine.name_en}</strong>
                                            <small className="table-secondary">
                                                {[listing.medicine.strength_text, listing.medicine.dosage_form,
                                                    listing.medicine.pack_size && listing.medicine.pack_unit
                                                    && Number(listing.medicine.pack_size) + ' ' + listing.medicine.pack_unit].filter(Boolean).join(' · ')}
                                            </small>
                                            <small className="table-secondary">{listing.selling_price} {listing.currency} each</small>
                                        </div>
                                    </div>
                                    {(review || prescriptionPage) ? <span>Quantity {quantity}</span> : <>
                                        <Field label={'Quantity for ' + listing.medicine.name_en}><input type="number" min="1" max={listing.available_quantity}
                                            required value={quantity} disabled={busy} onChange={(event) => updateCart(cart.map((line, i) => i === index
                                                ? { ...line, quantity: event.target.value } : line))} /></Field>
                                        <button className="button secondary destructive-action" type="button" disabled={busy}
                                            onClick={() => updateCart(cart.filter((_, i) => i !== index))}>Remove</button>
                                    </>}
                                </li>)}</ul>
                                {prescriptionPage && !review && <button className="button secondary" type="button" disabled={busy}
                                    onClick={() => updateCart([])}>Clear pharmacy selection</button>}
                            </section>
                            {review?.pickup_documents_required && <section className="panel reservation-panel reservation-booking-card">
                                {reusePickupDocuments || pickupDocumentId
                                    ? <>
                                        <h2>Pickup documents</h2>
                                        <p>Pickup documents are ready. Bring both originals when you collect the reservation.</p>
                                    </>
                                    : <PickupDocumentFields busy={busy} />}
                            </section>}
                        </div>
                        <aside className="panel reservation-panel reservation-booking-card reservation-booking-summary">
                            <h2>Reservation summary</h2>
                            <div className="reservation-booking-location">
                                <p>Pickup pharmacy</p>
                                <a href={'/pharmacies/' + pharmacy.id}>{pharmacy.name_en}</a>
                                {(pharmacy.address || pharmacy.city) && <p dir="auto">{pharmacy.address || pharmacy.city}</p>}
                            </div>
                            {review ? <Totals pricing={review} /> : <p>Review the total, including the service fee, before you confirm.</p>}
                            <p>Pay at the pharmacy when you collect your reservation.</p>
                            <button className="button primary" disabled={busy}>{review ? 'Confirm reservation' : 'Review total'}</button>
                            {review && <button className="button secondary" type="button" disabled={busy}
                                onClick={() => setReview(null)}>Back to items</button>}
                        </aside>
                    </form>
                </section>}
                {cardSelection && !review && !loadingSelection && !selectionUnavailable && <section className="panel reservation-panel reservation-booking-card reservation-add-medicine">
                    <h2>Find another medicine at this pharmacy</h2>
                    <form className="reservation-search" onSubmit={(event) => {
                        event.preventDefault();
                        const search = new FormData(event.currentTarget).get('search').trim();
                        if (search) findMedicine(search);
                    }}>
                        <Field label="Medicine name"><input name="search" type="search" defaultValue={startingSearch} maxLength={cardSelection ? 100 : 150} required /></Field>
                        <button className="button primary" disabled={busy || review !== null}>Search</button>
                    </form>
                    {results?.length === 0 && <p>No available packages found.</p>}
                    <ul className="reservation-lines">{results?.map(listing => <li key={listing.id}>
                        <span><strong>{listing.medicine.name_en}</strong> · {listing.pharmacy.name_en}
                            <small className="table-secondary">{listing.selling_price} {listing.currency} each</small></span>
                        <button className="button secondary" disabled={busy || review !== null || cart.some(line => line.listing.id === listing.id)
                            || (cart.length > 0 && cart[0].listing.pharmacy.id !== listing.pharmacy.id)}
                            onClick={() => updateCart([...cart, { listing, quantity: 1 }])}>Add</button>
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

function ReservationApp() {
    const { user } = useAuth();

    return <ReservationPage key={user?.id ?? 'guest'} />;
}

const historyReturn = !historyPage && historyCheckoutReturn(startingQuery);
if (historyReturn) window.location.replace(historyReturn);
else createRoot(root).render(<AuthProvider><ReservationApp /></AuthProvider>);

