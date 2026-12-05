import { useState } from 'react';
import { Field } from '../admin/ui';

function PharmacyHeading({ pharmacy }) {
    return <header>
        <h3>{pharmacy.name_en}</h3>
        <p>{[pharmacy.city, pharmacy.address].filter(Boolean).join(' · ')}</p>
    </header>;
}

function PartialPharmacyMatch({ match }) {
    return <article className="prescription-pharmacy">
        <PharmacyHeading pharmacy={match.pharmacy} />
        <ul className="reservation-lines prescription-stock-lines">
            {match.items.map((item, index) => {
                let availability = 'Out of stock here';
                if (item.selected_listing_id !== null) {
                    availability = 'In stock · ' + item.quantity + (item.quantity === 1 ? ' package' : ' packages');
                } else if (item.available_quantity > 0 && item.available_quantity < item.quantity) {
                    availability = 'Only ' + item.available_quantity + ' of ' + item.quantity + ' packages available';
                } else if (item.available_quantity > 0) {
                    availability = 'Stock overlaps another selected medicine';
                }
                return <li key={index}>
                    <span>{item.name} · {item.strength}</span>
                    <strong>{availability}</strong>
                </li>;
            })}
        </ul>
    </article>;
}

function PharmacyMatch({ match, busy, onChoose }) {
    const [selectedIds, setSelectedIds] = useState(() => match.items.map(item => item.selected_listing_id));
    const duplicate = new Set(selectedIds).size !== selectedIds.length;
    const { pharmacy, items } = match;

    return <article className="prescription-pharmacy">
        <PharmacyHeading pharmacy={pharmacy} />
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
    const partial = page.match_type === 'partial';
    return <section className="panel reservation-panel" aria-busy={busy}>
        <h2>{partial ? 'Pharmacies with partial stock' : page.match_type === 'none'
            ? 'No matching stock' : 'Pharmacies with every medicine in stock'}</h2>
        {partial && <p>No pharmacy can fill the full order. Compare the available medicines at each pharmacy below.</p>}
        {page.match_type === 'none' && <p>No pharmacy has stock matching the selected medicines and strengths.</p>}
        {matches.map(match => partial
            ? <PartialPharmacyMatch key={match.pharmacy.id} match={match} />
            : <PharmacyMatch key={match.pharmacy.id} match={match} busy={busy} onChoose={onChoose} />)}
        {page.last_page > 1 && <nav className="customer-list-pagination" aria-label="Matching pharmacy pages">
            <button type="button" className="button secondary" disabled={busy || page.current_page <= 1}
                onClick={() => onPage(page.current_page - 1)}>Previous</button>
            <span>Page {page.current_page} of {page.last_page}</span>
            <button type="button" className="button secondary" disabled={busy || page.current_page >= page.last_page}
                onClick={() => onPage(page.current_page + 1)}>Next</button>
        </nav>}
    </section>;
}
