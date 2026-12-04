import { useEffect, useState } from 'react';
import { Field, Notice } from '../admin/ui';
import { searchAvailableMedicines } from '../services/catalog';
import { getCustomerAddress } from '../services/customerAddress';
import { listPublicInsurers } from '../services/insurance';
import { CustomerAddress } from './CustomerAddress';

export function AvailableMedicineSearch({ customerId, cart, locked, onAdd }) {
    const [address, setAddress] = useState(null);
    const [addressOpen, setAddressOpen] = useState(false);
    const [insurers, setInsurers] = useState([]);
    const [results, setResults] = useState(null);
    const [activeQuery, setActiveQuery] = useState(null);
    const [deferredQuery, setDeferredQuery] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [radius, setRadius] = useState('');
    const [sort, setSort] = useState('');

    useEffect(() => {
        const request = new AbortController();
        listPublicInsurers(request.signal)
            .then(({ data }) => setInsurers(data))
            .catch(exception => { if (!request.signal.aborted) setError(exception.message); });
        return () => request.abort();
    }, []);

    useEffect(() => {
        if (!customerId) return;
        const request = new AbortController();
        getCustomerAddress(request.signal)
            .then(({ data }) => setAddress(data))
            .catch(exception => { if (!request.signal.aborted) setError(exception.message); });
        return () => request.abort();
    }, [customerId]);

    async function search(query, page = 1) {
        setBusy(true);
        setError('');
        try {
            setResults(await searchAvailableMedicines(new URLSearchParams({ ...query, page })));
            setActiveQuery(query);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    function submit(event) {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        fields.search = fields.search.trim();
        if (address && !fields.sort) fields.sort = 'distance';
        if (!fields.search) return;
        const query = Object.fromEntries(Object.entries(fields).filter(([, value]) => value));
        if ((query.radius || query.sort === 'distance') && !address) {
            setDeferredQuery(query);
            setAddressOpen(true);
            return;
        }
        search(query);
    }

    return <section className="panel reservation-panel">
        <h2>Find a medicine</h2>
        <Notice error>{error}</Notice>
        {customerId && <button className="text-button" type="button" onClick={() => setAddressOpen(true)}>
            {address ? 'Edit saved address' : 'Add an address for nearby search'}
        </button>}
        <form className="reservation-search" onSubmit={submit}>
            <Field label="Medicine name"><input name="search" type="search" maxLength={150} required /></Field>
            {customerId && <Field label="Search radius">
                <select name="radius" value={radius} onChange={event => { setRadius(event.target.value); if (sort === 'distance') setSort(''); }}>
                    <option value="">Any distance</option>
                    {[2, 5, 10, 20].map(km => <option key={km} value={km}>{km} km</option>)}
                </select>
            </Field>}
            <Field label="Sort by"><select name="sort" value={sort} onChange={event => setSort(event.target.value)}>
                <option value="">{address || radius ? 'Closest first' : 'Default order'}</option>
                {customerId && !address && !radius && <option value="distance">Closest first</option>}
                <option value="price">Lowest price</option>
            </select></Field>
            <Field label="Insurance company"><select name="insurer_id">
                <option value="">Any insurance company</option>
                {insurers.map(insurer => <option key={insurer.id} value={insurer.id}>{insurer.name}</option>)}
            </select></Field>
            <button className="button primary" disabled={busy || locked}>Search</button>
        </form>
        {results?.data.length === 0 && <p>No available packages match these filters.</p>}
        <ul className="reservation-lines">{results?.data.map(listing => <li key={listing.id}>
            <div><strong>{listing.medicine.name_en}</strong> · {listing.pharmacy.name_en}
                <small className="table-secondary">{listing.selling_price} {listing.currency} each
                    {listing.distance_km != null && <> · {listing.distance_km} km away</>}
                </small>
                <small className="table-secondary">Accepted insurance companies: {listing.pharmacy.insurance_companies?.map(insurer => insurer.name).join(', ') || 'None listed'}</small>
            </div>
            <button className="button secondary" disabled={busy || locked || cart.some(line => line.listing.id === listing.id)
                || (cart.length > 0 && cart[0].listing.pharmacy.id !== listing.pharmacy.id)}
                onClick={() => onAdd(listing)}>Add</button>
        </li>)}</ul>
        {results?.meta.last_page > 1 && <div className="reservation-paging">
            <button className="button secondary" disabled={busy || results.meta.current_page <= 1} onClick={() => search(activeQuery, results.meta.current_page - 1)}>Previous</button>
            <span>Page {results.meta.current_page} of {results.meta.last_page}</span>
            <button className="button secondary" disabled={busy || results.meta.current_page >= results.meta.last_page} onClick={() => search(activeQuery, results.meta.current_page + 1)}>Next</button>
        </div>}
        {addressOpen && <CustomerAddress address={address} onClose={() => { setAddressOpen(false); setDeferredQuery(null); }}
            onSave={saved => {
                setAddress(saved);
                if (sort === 'distance') setSort('');
                setAddressOpen(false);
                if (deferredQuery) search(deferredQuery);
                setDeferredQuery(null);
            }} />}
    </section>;
}
