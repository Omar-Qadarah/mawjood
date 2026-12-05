import { useEffect, useState } from 'react';
import { Details, Notice } from '../admin/ui';
import { getCustomerAddress } from '../services/customerAddress';
import CustomerSearchAddress from './CustomerSearchAddress';

export default function CustomerProfile({ user, onSignOut, busy }) {
    const [address, setAddress] = useState(undefined);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        getCustomerAddress(controller.signal).then(({ data }) => setAddress(data))
            .catch(exception => { if (!controller.signal.aborted) setError(exception.message); });
        return () => controller.abort();
    }, []);

    return <section className="panel reservation-panel">
        <Details values={{ Name: user.name, Email: user.email }} />
        <h2>Saved address</h2>
        <Notice error>{error}</Notice>
        {address === undefined && !error && <p role="status">Loading address…</p>}
        {address === null && <p>No address saved. You can still search by city.</p>}
        {address && <Details values={{ City: address.city, Street: address.street, Building: address.building }} />}
        <CustomerSearchAddress manage onSaved={data => { setAddress(data); setError(''); }} />
        <div className="customer-reservation-links">
            <a className="button secondary" href="/reserve?lang=en">Search medicines</a>
            <a className="button secondary" href="/my-reservations">My reservations</a>
            <button className="button secondary" type="button" onClick={onSignOut} disabled={busy}>Sign out</button>
        </div>
    </section>;
}
