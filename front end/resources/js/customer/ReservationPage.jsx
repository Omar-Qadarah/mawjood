import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, signIn } from '../admin/api';
import { Field, Notice, Status } from '../admin/ui';
import '../admin/admin.css';
import './reservation.css';

const root = document.querySelector('#mawjood-reserve');
const startingQuery = new URLSearchParams(window.location.search);
const startingReservation = startingQuery.get('reservation');

function Totals({ pricing, pickedUp = false, sandboxPaid = false }) {
    return <dl className="reservation-totals">
        <div><dt>Products subtotal</dt><dd>{pricing.subtotal} {pricing.currency}</dd></div>
        <div><dt>Mawjood service fee (5%)</dt><dd>{pricing.service_fee} {pricing.currency}</dd></div>
        <div><dt>{pickedUp ? 'Receipt total' : sandboxPaid ? 'Reservation total' : 'Total due at pickup'}</dt><dd>{pricing.total} {pricing.currency}</dd></div>
    </dl>;
}

function ReservationPage() {
    const [user, setUser] = useState(undefined);
    const [results, setResults] = useState(null);
    const [cart, setCart] = useState([]);
    const [review, setReview] = useState(null);
    const [reservation, setReservation] = useState(null);
    const [pickupCode, setPickupCode] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [key, setKey] = useState(() => crypto.randomUUID());

    useEffect(() => {
        let current = true;
        api('/auth/me').then(({ data }) => {
            if (current) setUser(data);
        }).catch(() => { if (current) setUser(null); });
        return () => { current = false; };
    }, []);

    useEffect(() => {
        if (user?.platform_role !== 'customer' || !/^\d+$/.test(startingReservation ?? '')) return;
        let current = true;
        const endpoint = '/reservations/' + startingReservation;
        api(endpoint).then(async ({ data }) => {
            if (!current) return;
            setReservation(data);
            if (startingQuery.get('checkout') === 'returned' && data.stripe_sandbox?.can_refresh) {
                const payment = await api(endpoint + '/stripe-sandbox/status', { method: 'POST' });
                if (current) setReservation({ ...data, stripe_sandbox: payment.data });
            }
        }).catch((exception) => { if (current) setError(exception.message); });
        return () => { current = false; };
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
        <header><a href="/" className="reservation-brand">Mawjood</a><h1>Reserve medicine</h1></header>
        <Notice error>{error}</Notice>
        {user === undefined ? <p role="status">Loading…</p>
            : user === null ? <section className="panel reservation-panel">
                <h2>Customer sign in</h2>
                <form onSubmit={(event) => {
                    event.preventDefault();
                    const fields = new FormData(event.currentTarget);
                    run(async () => setUser(await signIn({ email: fields.get('email'), password: fields.get('password') })));
                }}>
                    <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
                    <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
                    <button className="button primary" disabled={busy}>Sign in</button>
                    <a className="text-button" href="/signup">Create an account</a>
                </form>
            </section>
            : user.platform_role !== 'customer' ? <section className="panel reservation-panel">
                <p>Sign in with a customer account to reserve medicine.</p>
                <button className="button secondary" disabled={busy} onClick={() => run(async () => {
                    await api('/auth/logout', { method: 'POST' });
                    setUser(null);
                })}>Sign out</button>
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
                {reservation.stripe_sandbox?.can_start && <div className="reservation-sandbox">
                    <p>Pay at pickup or try Stripe with test card details. Sandbox charges are simulated in USD.</p>
                    <button className="button secondary" disabled={busy} onClick={() => run(async () => {
                        const endpoint = '/reservations/' + reservation.id;
                        const { data } = await api(endpoint + '/stripe-sandbox', { method: 'POST' });
                        if (data.url) window.location.assign(data.url);
                        else showReservation((await api(endpoint)).data);
                    })}>Try Stripe test checkout · USD {reservation.stripe_sandbox.amount_usd}</button>
                </div>}
                {reservation.stripe_sandbox?.can_refresh && <button className="button secondary" disabled={busy}
                    onClick={() => run(async () => {
                        const { data } = await api('/reservations/' + reservation.id + '/stripe-sandbox/status', { method: 'POST' });
                        setReservation({ ...reservation, stripe_sandbox: data });
                    })}>Check sandbox payment status</button>}
                {reservation.status === 'confirmed' && (pickupCode ? <p role="status">Pickup code <strong>{pickupCode}</strong></p>
                    : <button className="button primary" disabled={busy} onClick={() => run(async () => {
                        const { data } = await api('/reservations/' + reservation.id + '/pickup-code', { method: 'POST' });
                        setPickupCode(data.pickup_code);
                    })}>Show pickup code</button>)}
                {['pending', 'confirmed'].includes(reservation.status) && <button className="button secondary" disabled={busy}
                    onClick={() => run(async () => showReservation((await api('/reservations/' + reservation.id)).data))}>Refresh status</button>}
                <a className="text-button" href="/reserve">New reservation</a>
            </section>
            : <>
                <section className="panel reservation-panel">
                    <h2>Find a medicine</h2>
                    <form className="reservation-search" onSubmit={(event) => {
                        event.preventDefault();
                        const search = new FormData(event.currentTarget).get('search').trim();
                        if (search) run(async () => setResults((await api('/medicines/search?' + new URLSearchParams({ search }))).data));
                    }}>
                        <Field label="Medicine name"><input name="search" type="search" maxLength={150} required /></Field>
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
                </section>
                {cart.length > 0 && <section className="panel reservation-panel">
                    <h2>{review ? 'Review and confirm' : 'Your reservation'}</h2>
                    <p>{cart[0].listing.pharmacy.name_en}</p>
                    <form onSubmit={(event) => {
                        event.preventDefault();
                        if (review) {
                            run(async () => {
                                const { data } = await api('/reservations', { method: 'POST', body: {
                                    ...payload(), idempotency_key: key, expected_total: review.total, expected_currency: review.currency,
                                } });
                                showReservation(data);
                            });
                        } else {
                            run(async () => setReview((await api('/reservations/quote', { method: 'POST', body: payload() })).data));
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

createRoot(root).render(<ReservationPage />);

