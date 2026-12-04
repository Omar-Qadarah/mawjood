import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { AvailableMedicineSearch } from './AvailableMedicineSearch';
import { CustomerAddress } from './CustomerAddress';
import { getCustomerAddress } from '../services/customerAddress';
import { refreshCheckout, startCheckout } from '../services/checkout';
import { createReservation, getCustomerReservation, getPickupCode, quoteReservation } from '../services/reservations';
import { Field, Icon, Notice, Status } from '../admin/ui';
import '../admin/admin.css';
import './reservation.css';

const root = document.querySelector('#mawjood-reserve');
const startingQuery = new URLSearchParams(window.location.search);
const profilePage = window.location.pathname.endsWith('/profile');
const startingReservation = profilePage ? null : startingQuery.get('reservation');

function Totals({ pricing, pickedUp = false, sandboxPaid = false }) {
    return <dl className="reservation-totals">
        <div><dt>Products subtotal</dt><dd>{pricing.subtotal} {pricing.currency}</dd></div>
        <div><dt>Mawjood service fee (5%)</dt><dd>{pricing.service_fee} {pricing.currency}</dd></div>
        <div><dt>{pickedUp ? 'Receipt total' : sandboxPaid ? 'Reservation total' : 'Total due at pickup'}</dt><dd>{pricing.total} {pricing.currency}</dd></div>
    </dl>;
}

function ReservationPage() {
    const { user, login, logout } = useAuth();
    const [signInOpen, setSignInOpen] = useState(profilePage);
    const [profileAddress, setProfileAddress] = useState(undefined);
    const [profileAddressOpen, setProfileAddressOpen] = useState(false);
    const [cart, setCart] = useState([]);
    const [review, setReview] = useState(null);
    const [reservation, setReservation] = useState(null);
    const [pickupCode, setPickupCode] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [key, setKey] = useState(() => crypto.randomUUID());

    useEffect(() => {
        if (user?.platform_role !== 'customer' || !/^\d+$/.test(startingReservation ?? '')) return;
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
        if (!profilePage || user?.platform_role !== 'customer') return;
        const request = new AbortController();
        getCustomerAddress(request.signal).then(({ data }) => setProfileAddress(data))
            .catch(exception => { if (!request.signal.aborted) setError(exception.message); });
        return () => request.abort();
    }, [user]);

    useEffect(() => {
        if (user === null) {
            setReservation(null);
            setPickupCode(null);
            setProfileAddress(undefined);
            setProfileAddressOpen(false);
            setReview(null);
        }
    }, [user]);

    const pendingId = reservation?.status === 'pending' ? reservation.id : null;

    useEffect(() => {
        if (!pendingId || user?.platform_role !== 'customer') return;
        const request = new AbortController();
        let checking = false;

        async function checkStatus() {
            if (checking || document.visibilityState !== 'visible') return;
            checking = true;
            try {
                const { data } = await getCustomerReservation(pendingId, request.signal);
                if (!request.signal.aborted) {
                    setReservation(current => current?.id === pendingId && current.status === 'pending' ? data : current);
                }
            } catch {
                // The next check retries. The manual refresh button reports errors immediately.
            } finally {
                checking = false;
            }
        }

        const timer = window.setInterval(checkStatus, 15000);
        document.addEventListener('visibilitychange', checkStatus);
        return () => {
            request.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', checkStatus);
        };
    }, [pendingId, user?.platform_role]);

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

    function updateCart(next) {
        setCart(next);
        setReview(null);
        setKey(crypto.randomUUID());
        setError('');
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
        url.searchParams.delete('checkout');
        window.history.replaceState(null, '', url);
    }

    return <main className="reservation-page">
        <header><a href="/" className="reservation-brand">Mawjood</a><h1>{profilePage ? 'My profile' : 'Reserve medicine'}</h1>
            {user?.platform_role === 'customer' && <a className="text-button" href={profilePage ? '/reserve' : '/profile'}>
                {profilePage ? 'Find a medicine' : 'My profile'}
            </a>}
        </header>
        <Notice error>{error}</Notice>
        {user !== undefined && !profilePage && !reservation && (user === null || user.platform_role === 'customer') && <AvailableMedicineSearch
            key={user?.id ?? 'guest'} customerId={user?.id} cart={cart} locked={busy || review !== null}
            onAdd={listing => updateCart([...cart, { listing, quantity: 1 }])} />}
        {user === undefined ? <p role="status">Loading…</p>
            : user === null ? (cart.length > 0 || signInOpen ? <section className="panel reservation-panel">
                <h2>Customer sign in</h2>
                {cart.length > 0 && <p>Sign in to reserve your selection at {cart[0].listing.pharmacy.name_en}.</p>}
                <form onSubmit={(event) => {
                    event.preventDefault();
                    const fields = new FormData(event.currentTarget);
                    run(() => login({ email: fields.get('email'), password: fields.get('password') }));
                }}>
                    <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
                    <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
                    <button className="button primary" disabled={busy}>Sign in</button>
                    <a className="text-button" href="/signup">Create an account</a>
                </form>
            </section> : <button className="button secondary reservation-sign-in" onClick={() => setSignInOpen(true)}>Sign in</button>)
            : user.platform_role !== 'customer' ? <section className="panel reservation-panel">
                <p>Sign in with a customer account to reserve medicine.</p>
                <button className="button secondary" disabled={busy} onClick={() => run(logout)}>Sign out</button>
            </section>
            : profilePage ? <section className="panel reservation-panel">
                <h2>Saved address</h2>
                {profileAddress === undefined && !error && <p role="status">Loading address…</p>}
                {profileAddress === null && <p>Add your address to search for medicine nearby.</p>}
                {profileAddress && <p>{profileAddress.street}, {profileAddress.building}, {profileAddress.city}</p>}
                {profileAddress !== undefined && <button className="button primary" onClick={() => setProfileAddressOpen(true)}>
                    {profileAddress ? 'Edit saved address' : 'Add address'}
                </button>}
                <button className="button secondary" disabled={busy} onClick={() => run(logout)}>Sign out</button>
                {profileAddressOpen && <CustomerAddress address={profileAddress} onClose={() => setProfileAddressOpen(false)}
                    onSave={saved => { setProfileAddress(saved); setProfileAddressOpen(false); }} />}
            </section>
            : reservation ? <section className="panel reservation-panel">
                <h2>{reservation.receipt ? 'Pickup receipt' : 'Reservation ' + reservation.code}</h2>
                <Status status={reservation.status} />
                {reservation.receipt && <p>Reservation {reservation.code} · {new Date(reservation.receipt.picked_up_at).toLocaleString()}</p>}
                <ul className="reservation-lines">{reservation.items.map(item => <li key={item.inventory_item_id}>
                    <span>{item.quantity} × {item.medicine_name_snapshot}</span>
                    <strong>{item.unit_price} {reservation.pricing?.currency ?? ''} each</strong>
                </li>)}</ul>
                {reservation.receipt ? <Totals pricing={reservation.receipt} pickedUp />
                    : ['pending', 'confirmed'].includes(reservation.status) && reservation.pricing
                    && <Totals pricing={reservation.pricing} sandboxPaid={reservation.stripe_sandbox?.paid} />}
                {reservation.stripe_sandbox?.paid && <p role="status">Stripe sandbox payment verified. No money moved.</p>}
                {reservation.stripe_sandbox?.can_start && <section className="reservation-payment" aria-labelledby="reservation-payment-title">
                    <div>
                        <h3 id="reservation-payment-title">Payment</h3>
                        <p>Pay online with a Stripe test card, or pay when you pick up your medicine.</p>
                    </div>
                    <button className="button primary reservation-payment-button" disabled={busy} onClick={() => run(async () => {
                        const { data } = await startCheckout(reservation.id);
                        if (data.url) window.location.assign(data.url);
                        else showReservation((await getCustomerReservation(reservation.id)).data);
                    })}>
                        <span className="reservation-payment-label"><Icon name="payment" /> Pay now with Stripe</span>
                        <span>USD {reservation.stripe_sandbox.amount_usd}</span>
                    </button>
                    <small>Test mode · No real charge</small>
                </section>}
                {reservation.stripe_sandbox?.can_refresh && <button className="button secondary" disabled={busy}
                    onClick={() => run(async () => {
                        const { data } = await refreshCheckout(reservation.id);
                        setReservation({ ...reservation, stripe_sandbox: data });
                    })}>Check sandbox payment status</button>}
                {reservation.status === 'confirmed' && (pickupCode ? <p role="status">Pickup code <strong>{pickupCode}</strong></p>
                    : <button className="button primary" disabled={busy} onClick={() => run(async () => {
                        const { data } = await getPickupCode(reservation.id);
                        setPickupCode(data.pickup_code);
                    })}>Show pickup code</button>)}
                {['pending', 'confirmed'].includes(reservation.status) && <button className="button secondary" disabled={busy}
                    onClick={() => run(async () => showReservation((await getCustomerReservation(reservation.id)).data))}>Refresh status</button>}
                <a className="text-button" href="/reserve">New reservation</a>
            </section>
            : <>
                {cart.length > 0 && <section className="panel reservation-panel">
                    <h2>{review ? 'Review and confirm' : 'Your reservation'}</h2>
                    <p>{cart[0].listing.pharmacy.name_en}</p>
                    <form onSubmit={(event) => {
                        event.preventDefault();
                        if (review) {
                            run(async () => {
                                const { data } = await createReservation({
                                    ...payload(), idempotency_key: key, expected_total: review.total, expected_currency: review.currency,
                                });
                                showReservation(data);
                            });
                        } else {
                            run(async () => setReview((await quoteReservation(payload())).data));
                        }
                    }}>
                        <ul className="reservation-lines">{cart.map(({ listing, quantity }, index) => <li key={listing.id}>
                            <span>{listing.medicine.name_en}</span>
                            {review ? <span>Quantity {quantity}</span> : <>
                                <Field label={'Quantity for ' + listing.medicine.name_en}><input type="number" min="1" max={listing.available_quantity}
                                    required value={quantity} disabled={busy} onChange={(event) => updateCart(cart.map((line, i) => i === index
                                        ? { ...line, quantity: event.target.value } : line))} /></Field>
                                <button className="button secondary" type="button" disabled={busy}
                                    onClick={() => updateCart(cart.filter((_, i) => i !== index))}>Remove</button>
                            </>}
                        </li>)}</ul>
                        {review && <>
                            <Totals pricing={review} />
                            <p>Pay at the pharmacy when you collect your reservation.</p>
                            <button className="button secondary" type="button" disabled={busy} onClick={() => setReview(null)}>Back to items</button>
                        </>}
                        <button className="button primary" disabled={busy}>{review ? 'Confirm reservation' : 'Review total'}</button>
                    </form>
                </section>}
            </>}
    </main>;
}

createRoot(root).render(<AuthProvider><ReservationPage /></AuthProvider>);

