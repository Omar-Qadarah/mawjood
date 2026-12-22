import { laravelSettings } from '../services/laravel.js';
import { useState } from 'react';
import { Field } from '../admin/ui';

const arabic = laravelSettings.language === 'ar';

function PharmacyMatch({ match, partial, busy, onChoose }) {
    const [selectedIds, setSelectedIds] = useState(() => match.items.map(item => item.selected_listing_id));
    const { pharmacy, items } = match;
    const selectedPackages = items.map((item, index) => item.packages.find(listing => listing.id === selectedIds[index]));
    const quantities = items.map((item, index) => selectedPackages[index]
        ? Math.min(item.quantity, selectedPackages[index].available_quantity) : 0);
    const reservation = items.flatMap((_, index) => quantities[index] > 0
        ? [{ listing: selectedPackages[index], quantity: quantities[index], partial }] : []);
    const duplicate = new Set(reservation.map(item => item.listing.id)).size !== reservation.length;
    const needsPackage = !partial && selectedPackages.some(listing => !listing);

    return <article className="prescription-pharmacy">
        <header>
            <h3>{pharmacy.name_en}</h3>
            <p>{[pharmacy.city, pharmacy.address].filter(Boolean).join(' · ')}</p>
        </header>
        <div className="prescription-package-options">
            {items.map((item, index) => {
                const quantity = quantities[index];
                const medicine = [item.name, item.strength].filter(Boolean).join(' · ');
                const strengthWarning = item.strength_mismatch && <p role="status">{arabic
                    ? 'لا يوجد تطابق مع التركيز المدخل. تحقّق من الوصفة قبل اختيار عبوة بتركيز مختلف.'
                    : 'No package matches the entered strength. Check the prescription before choosing a different strength.'}</p>;
                if (item.packages.length === 0) {
                    return <div className="prescription-unavailable" key={index}>
                        <span>{medicine}</span>
                        <strong>Out of stock here</strong>
                        {strengthWarning}
                    </div>;
                }

                return <div className="prescription-stock-option" key={index}>
                    {item.suggested_name && <p role="status">{arabic ? 'هل تقصد' : 'Did you mean'} <bdi>{item.suggested_name}</bdi>?</p>}
                    {strengthWarning}
                    <Field label={medicine + ' · ' + item.quantity + ' requested'}>
                        <select value={selectedIds[index] ?? ''} disabled={busy} onChange={event => {
                            const selected = event.target.value ? Number(event.target.value) : null;
                            setSelectedIds(current => current.map((id, line) => line === index ? selected : id));
                        }}>
                            {(partial || !item.strength || item.strength_mismatch || item.suggested_name) && <option value="">{partial ? 'Skip this medicine' : 'Choose a package'}</option>}
                            {item.packages.map(option => <option key={option.id} value={option.id}>
                                {[option.medicine.name_en, option.medicine.strength_text, `${option.medicine.pack_size} ${option.medicine.pack_unit}`, `${option.selling_price} ${option.currency}`].filter(Boolean).join(' · ')}
                                {partial && ' · ' + Math.min(item.quantity, option.available_quantity) + ' available for this order'}
                            </option>)}
                        </select>
                    </Field>
                    {partial && <p>{quantity > 0
                        ? quantity + ' of ' + item.quantity + ' packages will be reserved'
                        : 'This medicine will be skipped'}</p>}
                </div>;
            })}
        </div>
        {duplicate && <p role="status">Choose a different package for each medicine line.</p>}
        <button type="button" className="button primary" disabled={busy || duplicate || needsPackage || reservation.length === 0}
            onClick={() => onChoose(reservation, items.flatMap((item, index) => {
                const quantity = item.quantity - quantities[index];
                return quantity > 0 ? [{ name: item.name, strength: item.strength, quantity }] : [];
            }))}>
            {partial ? 'Add available medicines to reservation' : 'Add all to reservation'}
        </button>
    </article>;
}

export default function PrescriptionPharmacyResults({ matches, page, busy, onPage, onChoose }) {
    const partial = page.match_type === 'partial';
    return <section className="panel reservation-panel" aria-busy={busy}>
        <h2>{partial ? 'Pharmacies with partial stock' : page.match_type === 'none'
            ? 'No matching stock' : 'Pharmacies with every medicine in stock'}</h2>
        {partial && <p>No pharmacy can fill the full order. Choose a pharmacy and review which medicines and quantities you want to reserve there.</p>}
        {page.match_type === 'none' && <p>No pharmacy has stock matching the selected medicines.</p>}
        {matches.map(match => <PharmacyMatch key={match.pharmacy.id} match={match}
            partial={partial} busy={busy} onChoose={onChoose} />)}
        {page.last_page > 1 && <nav className="customer-list-pagination" aria-label="Matching pharmacy pages">
            <button type="button" className="button secondary" disabled={busy || page.current_page <= 1}
                onClick={() => onPage(page.current_page - 1)}>Previous</button>
            <span>Page {page.current_page} of {page.last_page}</span>
            <button type="button" className="button secondary" disabled={busy || page.current_page >= page.last_page}
                onClick={() => onPage(page.current_page + 1)}>Next</button>
        </nav>}
    </section>;
}
