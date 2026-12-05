import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Field, Notice } from '../admin/ui';
import { searchPharmacies } from '../services/pharmacyDirectory';
import '../admin/admin.css';
import './reservation.css';

const root = document.querySelector('#mawjood-directory');

function PharmacyMap({ pharmacies, selected, onSelect }) {
    const container = useRef(null);
    const map = useRef(null);
    const markers = useRef(new Map());

    useEffect(() => {
        const instance = L.map(container.current).setView([31.2, 36.4], 7);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19,
        }).addTo(instance);
        map.current = instance;
        return () => instance.remove();
    }, []);

    useEffect(() => {
        const layer = L.featureGroup().addTo(map.current);
        markers.current.clear();
        for (const pharmacy of pharmacies) {
            if (pharmacy.latitude == null || pharmacy.longitude == null) continue;
            const label = document.createElement('span');
            label.textContent = pharmacy.name_en;
            const marker = L.circleMarker([pharmacy.latitude, pharmacy.longitude], {
                radius: 8, color: '#fff', weight: 2, fillColor: '#08766e', fillOpacity: 1,
            }).bindPopup(label).on('click', () => onSelect(pharmacy.id)).addTo(layer);
            markers.current.set(pharmacy.id, marker);
        }
        if (layer.getBounds().isValid()) map.current.fitBounds(layer.getBounds(), { padding: [32, 32], maxZoom: 14 });
        return () => layer.remove();
    }, [pharmacies, onSelect]);

    useEffect(() => {
        if (selected !== null) markers.current.get(selected)?.openPopup();
    }, [selected]);

    return <div ref={container} className="customer-directory-map" role="region" aria-label="Map of pharmacy results" />;
}

const empty = [];
function Directory() {
    const [city, setCity] = useState('');
    const [location, setLocation] = useState(null);
    const [locating, setLocating] = useState(true);
    const [locationNotice, setLocationNotice] = useState('');
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [selected, setSelected] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(true);
    const locationRequest = useRef(0);

    function locate() {
        const request = ++locationRequest.current;
        setLocating(true);
        setLocationNotice('');
        function unavailable() {
            if (request !== locationRequest.current) return;
            setLocating(false);
            setLocationNotice('Choose a city to browse pharmacies without sharing your location.');
        }
        if (!navigator.geolocation) return unavailable();
        navigator.geolocation.getCurrentPosition(({ coords }) => {
            if (request !== locationRequest.current) return;
            setCity('');
            setSelected(null);
            setPage(1);
            setLocation({ latitude: coords.latitude, longitude: coords.longitude });
            setLocating(false);
        }, unavailable, { timeout: 8000 });
    }

    useEffect(() => {
        locate();
        return () => { locationRequest.current++; };
    }, []);

    useEffect(() => {
        const request = new AbortController();
        setBusy(true);
        setError('');
        searchPharmacies(root.dataset.searchUrl, { city: city || undefined, ...location, page }, request.signal)
            .then(setResult)
            .catch(exception => {
                if (!request.signal.aborted) {
                    setResult(null);
                    setError(exception.response?.data?.message || 'Could not load pharmacies. Try reloading the page.');
                }
            })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [city, location, page]);

    const pharmacies = result?.pharmacies?.data ?? empty;
    return <main className="reservation-page customer-directory">
        <header><a href="/" className="reservation-brand">Mawjood</a><h1>Browse pharmacies</h1></header>
        <section className="panel reservation-panel">
            <div className="customer-directory-controls">
                <Field label="City"><select value={city} onChange={event => {
                    locationRequest.current++;
                    setLocating(false);
                    setLocationNotice('');
                    setCity(event.target.value);
                    setLocation(null);
                    setSelected(null);
                    setPage(1);
                }}>
                    <option value="">All cities</option>
                    {result?.cities?.map(name => <option key={name}>{name}</option>)}
                </select></Field>
                <button type="button" className="button secondary" disabled={locating} onClick={locate}>
                    {locating ? 'Waiting for location…' : 'Use my location'}
                </button>
            </div>
            <p role="status">{locationNotice || (location ? 'Closest pharmacies first by straight-line distance.' : '')}</p>
            <Notice error>{error}</Notice>
            <div className="customer-directory-results" aria-busy={busy}>
                <div>
                    <h2>{result ? result.pharmacies.total + ' pharmacies' : 'Pharmacies'}</h2>
                    {busy && <p role="status">Loading pharmacies…</p>}
                    {!busy && result && !pharmacies.length && <p>No pharmacies found in this city.</p>}
                    <ul className="reservation-lines">{pharmacies.map(pharmacy => <li key={pharmacy.id}>
                        <button type="button" className="button secondary" aria-pressed={selected === pharmacy.id}
                            onClick={() => setSelected(pharmacy.id)}>{pharmacy.name_en}</button>
                        <span className="table-secondary">{[pharmacy.city, pharmacy.address].filter(Boolean).join(' · ')}
                            {pharmacy.distance_km != null && ' · ' + Number(pharmacy.distance_km).toFixed(1) + ' km'}</span>
                    </li>)}</ul>
                    {result?.pharmacies.last_page > 1 && <nav className="customer-list-pagination" aria-label="Pharmacy pages">
                        <button className="button secondary" disabled={busy || page === 1} onClick={() => { setSelected(null); setPage(page - 1); }}>Previous</button>
                        <span>Page {page} of {result.pharmacies.last_page}</span>
                        <button className="button secondary" disabled={busy || page >= result.pharmacies.last_page} onClick={() => { setSelected(null); setPage(page + 1); }}>Next</button>
                    </nav>}
                </div>
                <PharmacyMap pharmacies={pharmacies} selected={selected} onSelect={setSelected} />
            </div>
        </section>
    </main>;
}

createRoot(root).render(<Directory />);
