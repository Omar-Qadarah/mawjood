import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CopyableValue, Details, Field, Notice } from '../admin/ui';
import { formatWeeklyHours } from '../pharmacyHours';
import { reservationSelectionUrl } from './reservationSelection';
import { listPharmacyMedicines } from '../services/pharmacyDirectory';
import '../admin/admin.css';
import './reservation.css';
import './pharmacy-profile.css';

const PharmacyMap = lazy(() => import('./PharmacyMap'));
const root = document.querySelector('#mawjood-pharmacy-profile');
const profile = JSON.parse(root.dataset.profile);
const mapLocation = [{
    id: profile.id, name_en: profile.name, latitude: profile.coordinates[0], longitude: profile.coordinates[1],
}];
const directions = 'https://www.google.com/maps/dir/?' + new URLSearchParams({
    api: '1', destination: profile.coordinates.join(','),
});

function MedicineCatalog() {
    const [filters, setFilters] = useState({ search: '', dispensing: '', page: 1 });
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const request = new AbortController();
        setBusy(true);
        setError('');
        listPharmacyMedicines(root.dataset.medicineUrl, filters, request.signal)
            .then(data => { if (!request.signal.aborted) setResult(data); })
            .catch(exception => { if (!request.signal.aborted) { setResult(null); setError(exception.message); } })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [filters]);

    function search(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setFilters({ search: form.get('search').trim(), dispensing: form.get('dispensing'), page: 1 });
    }

    return <section className="panel reservation-panel pharmacy-profile-catalog" aria-labelledby="pharmacy-medicines" aria-busy={busy}>
        <h2 id="pharmacy-medicines">Medicines in stock</h2>
        <form className="pharmacy-profile-filters" onSubmit={search}>
            <Field label="Search medicines"><input name="search" type="search" maxLength={100} /></Field>
            <Field label="Prescription filter"><select name="dispensing">
                <option value="">All medicines</option>
                <option value="prescription">Prescription required</option>
                <option value="other">Other medicines</option>
            </select></Field>
            <button className="button primary" type="submit">Search</button>
        </form>
        <Notice error>{error}</Notice>
        {busy ? <p role="status">Loading medicines…</p> : result?.data.length === 0 ? <p>No matching medicines in stock.</p>
            : result && <ul className="pharmacy-medicine-cards">
                {result.data.map(({ id, medicine, selling_price, currency }) => <li key={id}>
                    <h3>{medicine.name_en}</h3>
                    <p>{[medicine.strength_text, medicine.dosage_form].filter(Boolean).join(' · ')}</p>
                    <p>{Number(medicine.pack_size)} {medicine.pack_unit} per package</p>
                    {medicine.dispensing_class === 'prescription' && <small>Prescription required</small>}
                    <strong>{selling_price} {currency}</strong>
                    <a className="button primary" href={reservationSelectionUrl({ pharmacy: profile.id, listing: id })}
                        aria-label={'Reserve for pickup: ' + medicine.name_en}>Reserve for pickup</a>
                </li>)}
            </ul>}
        {!busy && result?.meta.last_page > 1 && <nav className="customer-list-pagination" aria-label="Pharmacy medicine pages">
            <button className="button secondary" type="button" disabled={filters.page === 1}
                onClick={() => setFilters(current => ({ ...current, page: current.page - 1 }))}>Previous</button>
            <span>Page {filters.page} of {result.meta.last_page}</span>
            <button className="button secondary" type="button" disabled={filters.page >= result.meta.last_page}
                onClick={() => setFilters(current => ({ ...current, page: current.page + 1 }))}>Next</button>
        </nav>}
    </section>;
}

function PharmacyProfile() {
    const [avatar, setAvatar] = useState(profile.photoUrl);
    const initials = profile.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();

    return <main className="reservation-page pharmacy-profile">
        <header className="pharmacy-profile-nav">
            <a href="/" className="reservation-brand">Mawjood</a>
            <a className="text-button" href="/my-reservations">Back to My reservations</a>
        </header>
        <section className="panel pharmacy-profile-hero">
            <img className="pharmacy-profile-cover" src={profile.coverUrl} alt="" />
            <div className="pharmacy-profile-identity">
                <div className="pharmacy-profile-avatar" aria-hidden="true">
                    {avatar ? <img src={avatar} alt="" style={profile.photoPosition ? { objectPosition: profile.photoPosition } : undefined} onError={() => setAvatar(null)} /> : initials}
                </div>
                <div><h1>{profile.name}</h1><p>{profile.city}</p></div>
            </div>
        </section>
        <div className="pharmacy-profile-information">
            <section className="panel reservation-panel">
                <h2>Contact and opening hours</h2>
                {profile.phone ? <div className="customer-reservation-links pharmacy-profile-call">
                    <CopyableValue value={profile.phone} copyLabel="Copy phone number" />
                    <a className="button primary" href={'tel:' + profile.phone}>Call pharmacy</a>
                </div> : <p>Phone contact is unavailable.</p>}
                {profile.jfdaNumber && <Details values={{ 'JFDA pharmacy number': profile.jfdaNumber }} />}
                <Details values={{ 'Weekly hours': formatWeeklyHours(profile.openingHours) || 'Hours not available' }} />
                <Details values={{ 'Accepted insurers': profile.insurers.join(' · ') || 'None listed' }} />
            </section>
            <section className="panel reservation-panel pharmacy-profile-location">
                <h2>Location</h2>
                <p>{profile.address}</p>
                <Suspense fallback={<p>Loading map…</p>}>
                    <PharmacyMap pharmacies={mapLocation} label="Pharmacy location map" />
                </Suspense>
                <a className="button secondary" href={directions} target="_blank" rel="noopener noreferrer">Directions</a>
            </section>
        </div>
        <MedicineCatalog />
    </main>;
}

createRoot(root).render(<PharmacyProfile />);
