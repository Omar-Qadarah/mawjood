import { useState } from 'react';
import { Field } from '../admin/ui';

function PharmacyMatch({ match, busy, onChoose }) {
    const [selectedIds, setSelectedIds] = useState(() => match.items.map(item => item.selected_listing_id));
    const duplicate = new Set(selectedIds).size !== selectedIds.length;
    const { pharmacy, items } = match;

    return <article className="prescription-pharmacy">
        <header>
            <h3>{pharmacy.name_en}</h3>
            <p>{[pharmacy.city, pharmacy.address].filter(Boolean).join(' · ')}</p>
        </header>
        <div className="prescription-package-options">
            {items.map((item, index) => <Field key={index} label={item.name + ' · ' + item.strength + ' · ' + item.quantity + ' package(s)'}>
                <select value={selectedIds[index]} disabled={busy} onChange={event => {
                    const selected = Number(event.target.value);
                    setSelectedIds(current => current.map((id, line) => line === index ? selected : id));
                }}>
                    {item.packages.map(listing => <option key={listing.id} value={listing.id}>
                        {listing.medicine.name_en} · {listing.medicine.pack_size} {listing.medicine.pack_unit} · {listing.selling_price} {listing.currency}
                    </option>)}
                </select>
            </Field>)}
        </div>
        {duplicate && <p role="status">Choose a different package for each medicine line.</p>}
        <button type="button" className="button primary" disabled={busy || duplicate} onClick={() => onChoose(
            items.map((item, index) => ({
                listing: item.packages.find(listing => listing.id === selectedIds[index]),
                quantity: item.quantity,
            })),
        )}>Add all to reservation</button>
    </article>;
}

export default function PrescriptionPharmacyResults({ matches, page, busy, onPage, onChoose }) {
    return <section className="panel reservation-panel" aria-busy={busy}>
        <h2>Pharmacies with every medicine in stock</h2>
        {matches.length === 0 && <p>No pharmacy has every confirmed medicine at the requested quantities.</p>}
        {matches.map(match => <PharmacyMatch key={match.pharmacy.id} match={match} busy={busy} onChoose={onChoose} />)}
        {page.last_page > 1 && <nav className="customer-list-pagination" aria-label="Matching pharmacy pages">
            <button type="button" className="button secondary" disabled={busy || page.current_page <= 1}
                onClick={() => onPage(page.current_page - 1)}>Previous</button>
            <span>Page {page.current_page} of {page.last_page}</span>
            <button type="button" className="button secondary" disabled={busy || page.current_page >= page.last_page}
                onClick={() => onPage(page.current_page + 1)}>Next</button>
        </nav>}
    </section>;
}
