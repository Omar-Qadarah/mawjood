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
    const activeCoordinates = useRef(null);
    const focusPharmacy = useRef(null);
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
        activeCoordinates.current = null;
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
        const markers = new Map();

        function locate(coordinates) {
            const { x, y } = map.latLngToContainerPoint(coordinates);
            setAnchor({ x, y, below: y < map.getSize().y / 2 });
        }

        function openDetails(items, selected, marker, clicked) {
            window.clearTimeout(hoverTimer.current);
            pinned.current = clicked;
            activeMarker.current = marker;
            activeCoordinates.current = selected.coordinates;
            setSelection({ pharmacies: items });
            setSelectedId(selected.id);
            locate(selected.coordinates);
        }

        function zoomToPharmacy(item, items = [item]) {
            const focused = document.activeElement === markers.get(item.id)?.getElement();
            map.setView(item.coordinates, Math.max(map.getZoom(), 17), { animate: false });
            const marker = markers.get(item.id);
            openDetails(items, item, marker, true);
            if (focused) marker?.getElement()?.focus({ preventScroll: true });
        }
        focusPharmacy.current = zoomToPharmacy;

        function zoomToCluster(items, marker) {
            const focused = document.activeElement === marker.getElement();
            const bounds = L.latLngBounds(items.map(item => item.coordinates));
            const padding = L.point(44, 44);
            const zoom = Math.min(map.getMaxZoom(), map.getBoundsZoom(bounds, false, padding.multiplyBy(2)));
            closeDetails();
            if (zoom > map.getZoom()) {
                map.fitBounds(bounds, { padding, animate: false });
            } else {
                map.panTo(bounds.getCenter(), { animate: false });
            }
            const first = items[0];
            const expandedMarker = markers.get(first.id);
            if (items.every(item => markers.get(item.id) === expandedMarker)) {
                openDetails(items, first, expandedMarker, true);
            }
            if (focused) expandedMarker?.getElement()?.focus({ preventScroll: true });
        }

        function renderMarkers() {
            layers.clearLayers();
            markers.clear();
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
                        iconSize: multi ? [34, 34] : [36, 36], iconAnchor: multi ? [17, 17] : [18, 36] }),
                    alt: name, title: name, autoPanOnFocus: false,
                }).addTo(layers);
                marker.getElement()?.setAttribute('aria-label', name);
                for (const item of items) markers.set(item.id, marker);
                function activate() {
                    if (multi) zoomToCluster(items, marker);
                    else zoomToPharmacy(items[0]);
                }
                marker.on('click', activate);
                marker.on('keydown', ({ originalEvent }) => {
                    if (!['Enter', ' '].includes(originalEvent.key) || originalEvent.repeat) return;
                    originalEvent.preventDefault();
                    originalEvent.stopPropagation();
                    activate();
                });
                if (canHover && !multi) {
                    marker.on('mouseover', () => { if (!pinned.current) openDetails(items, items[0], marker, false); });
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
            if (activeCoordinates.current) locate(activeCoordinates.current);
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
            focusPharmacy.current = null;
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
                <select value={pharmacy.id} onChange={event => {
                    const item = selection.pharmacies.find(entry => entry.id === Number(event.target.value));
                    if (item) focusPharmacy.current?.(item, selection.pharmacies);
                }}>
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
