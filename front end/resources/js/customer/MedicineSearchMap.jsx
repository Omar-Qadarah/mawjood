import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from '../admin/ui';
import heroPin from './hero-pharmacy-pin.png';
import { pharmacyDirectionsUrl } from './medicine-map-location';

function PharmacyPhoto({ pharmacy, name }) {
    const [failed, setFailed] = useState(false);
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
    return <span className="medicine-pharmacy-photo" aria-hidden="true">
        {pharmacy.photo_url && !failed ? <img src={pharmacy.photo_url} alt="" onError={() => setFailed(true)} /> : initials}
    </span>;
}

export default function MedicineSearchMap({ pharmacies, words, localizedName, onUnavailable, fitAll }) {
    const host = useRef(null);
    const mapHost = useRef(null);
    const hoverTimer = useRef(null);
    const pinned = useRef(false);
    const activeMarker = useRef(null);
    const [anchor, setAnchor] = useState(null);
    const [selection, setSelection] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    const [ready, setReady] = useState(false);
    const pharmacy = selection?.pharmacies.find(item => item.id === selectedId);

    function closeDetails(restoreFocus = false) {
        window.clearTimeout(hoverTimer.current);
        pinned.current = false;
        setSelection(null);
        if (restoreFocus) activeMarker.current?.getElement()?.focus({ preventScroll: true });
        activeMarker.current = null;
    }

    function delayClose() {
        if (pinned.current) return;
        window.clearTimeout(hoverTimer.current);
        hoverTimer.current = window.setTimeout(() => closeDetails(), 230);
    }

    useEffect(() => {
        let map;
        const canvas = mapHost.current;
        try {
            map = L.map(canvas, { scrollWheelZoom: false, touchZoom: true, keyboard: true, zoomAnimation: false, zoomSnap: 0.25 });
        } catch {
            onUnavailable();
            return;
        }
        const layers = L.layerGroup().addTo(map);
        const canHover = window.matchMedia('(hover: hover)').matches;

        function locate(coordinates) {
            const { x, y } = map.latLngToContainerPoint(coordinates);
            setAnchor({ x, y, below: y < map.getSize().y / 2 });
        }

        function renderMarkers() {
            layers.clearLayers();
            const groups = [];
            for (const item of pharmacies) {
                const point = map.project(item.coordinates);
                const group = groups.find(candidate => candidate.point.distanceTo(point) < 50);
                if (group) group.items.push(item);
                else groups.push({ point, items: [item] });
            }
            for (const { items } of groups) {
                const multi = items.length > 1;
                const coordinates = items[0].coordinates;
                const name = multi ? words.cluster(items.length) : localizedName(items[0]);
                const art = document.createElement(multi ? 'span' : 'img');
                if (multi) art.textContent = items.length;
                else { art.src = heroPin; art.alt = ''; }
                const marker = L.marker(coordinates, {
                    icon: L.divIcon({ html: art, className: 'medicine-map-pin' + (multi ? ' medicine-map-cluster' : ''),
                        iconSize: multi ? [34, 34] : [24, 33], iconAnchor: multi ? [17, 17] : [12, 33] }),
                    alt: name, title: name, autoPanOnFocus: false,
                }).addTo(layers);
                marker.getElement()?.setAttribute('aria-label', name);
                const show = clicked => {
                    window.clearTimeout(hoverTimer.current);
                    pinned.current = clicked;
                    activeMarker.current = marker;
                    setSelection({ coordinates, pharmacies: items });
                    setSelectedId(items[0].id);
                    locate(coordinates);
                };
                marker.on('click', () => show(true));
                if (canHover) {
                    marker.on('mouseover', () => { if (!pinned.current) show(false); });
                    marker.on('mouseout', delayClose);
                }
            }
        }

        const ranked = pharmacies.filter(item => Number.isFinite(item.distance_km))
            .sort((first, second) => first.distance_km - second.distance_km);
        const nearest = ranked.slice(0, 3).filter(item => map.distance(item.coordinates, ranked[0].coordinates) <= 20000);
        const initial = fitAll || !nearest.length ? pharmacies : nearest;
        const bounds = L.latLngBounds(initial.map(item => item.coordinates));
        map.fitBounds(bounds, { padding: [30, 42], maxZoom: 15, animate: false });
        map.zoomControl.setPosition(document.documentElement.dir === 'rtl' ? 'topright' : 'topleft');
        map.on('zoomend', () => { closeDetails(); renderMarkers(); });
        map.on('move', () => {
            if (activeMarker.current) locate(activeMarker.current.getLatLng());
        });
        map.on('click', () => closeDetails());
        renderMarkers();

        let pinchDelta = 0;
        let lastPinchAt = 0;
        function zoomWithTrackpad(event) {
            if (!event.ctrlKey || event.deltaY === 0) return;
            event.preventDefault();
            const now = performance.now();
            if (now - lastPinchAt > 160) pinchDelta = 0;
            lastPinchAt = now;
            pinchDelta += L.DomEvent.getWheelDelta(event);
            if (Math.abs(pinchDelta) < 30) return;
            map.setZoomAround(map.mouseEventToContainerPoint(event), map.getZoom() + Math.sign(pinchDelta));
            pinchDelta = 0;
        }
        canvas.addEventListener('wheel', zoomWithTrackpad, { passive: false });

        const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19,
        });
        let loadedTile = false;
        const timeout = window.setTimeout(() => { if (!loadedTile) onUnavailable(); }, 8000);
        tiles.on('tileload', () => {
            if (loadedTile) return;
            loadedTile = true;
            window.clearTimeout(timeout);
            setReady(true);
        });
        tiles.on('load', () => { if (!loadedTile) onUnavailable(); });
        tiles.addTo(map);
        const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }));
        resize.observe(host.current);
        return () => {
            window.clearTimeout(hoverTimer.current);
            window.clearTimeout(timeout);
            resize.disconnect();
            canvas.removeEventListener('wheel', zoomWithTrackpad);
            map.stop();
            map.remove();
        };
    }, [pharmacies, words, localizedName, onUnavailable, fitAll]);

    return <section className="medicine-map" ref={host} aria-label={words.mapLabel} aria-busy={!ready}>
        <div className="medicine-map-canvas" ref={mapHost} dir="ltr" />
        {!ready && <p className="medicine-map-loading" role="status">{words.mapLoading}</p>}
        {pharmacy && anchor && <div className={'medicine-map-popup' + (anchor.below ? ' popup-below' : '')}
            style={{ '--anchor-x': anchor.x + 'px', '--anchor-y': anchor.y + 'px' }}
            onPointerEnter={() => window.clearTimeout(hoverTimer.current)} onPointerLeave={delayClose}
            onFocus={() => { window.clearTimeout(hoverTimer.current); pinned.current = true; }}
            onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeDetails(true); } }}>
            <button type="button" className="medicine-icon medicine-map-close" aria-label={words.closeDetails}
                onClick={() => closeDetails(true)}><Icon name="close" size={16} /></button>
            {selection.pharmacies.length > 1 && <label className="medicine-map-pharmacy-select">{words.choosePharmacy}
                <select value={pharmacy.id} onChange={event => setSelectedId(Number(event.target.value))}>
                    {selection.pharmacies.map(item => <option key={item.id} value={item.id}>{localizedName(item)}</option>)}
                </select>
            </label>}
            <div className="medicine-map-pharmacy">
                <PharmacyPhoto key={pharmacy.id} pharmacy={pharmacy} name={localizedName(pharmacy)} />
                <div>
                    <a href={pharmacy.profile_url}><strong><bdi>{localizedName(pharmacy)}</bdi></strong></a>
                    <p className="medicine-meta">{pharmacy.city}{pharmacy.distance_km !== null && <> · {pharmacy.distance_km} {words.km}</>}</p>
                    {pharmacy.open_now !== null && <p className="medicine-meta">{pharmacy.open_now ? words.open : words.closed}</p>}
                </div>
            </div>
            {pharmacy.insurance_companies?.length > 0 && <p className="medicine-meta">
                {pharmacy.insurance_companies.map(insurer => insurer.name).join(' · ')}
            </p>}
            <p className="medicine-map-medicines">{pharmacy.medicines?.map(localizedName).join(' · ')}</p>
            <a className="button primary" href={pharmacyDirectionsUrl(pharmacy)} target="_blank" rel="noopener noreferrer">
                <Icon name="location" size={16} />{words.directions}
            </a>
        </div>}
    </section>;
}
