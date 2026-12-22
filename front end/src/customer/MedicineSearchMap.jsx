import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import PublicImage from './PublicImage.jsx';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from '../admin/ui';
import heroPin from './hero-pharmacy-pin.png';
import pharmacyMapSymbol from './pharmacy-map-symbol.svg?raw';
import { pharmacyDirectionsUrl } from './medicine-map-location';
import { directoryImage } from './directoryImage';
import { createTourPainter } from '../components/auth/customerTourPainter';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';
import { places } from '../places';
import { cityViews } from '../components/auth/customerTourViews';

function PharmacyPhoto({ pharmacy, name }) {
    const [failed, setFailed] = useState(false);
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
    return <span className="medicine-pharmacy-photo" aria-hidden="true">
        {pharmacy.photo_url && !failed ? <PublicImage maxWidth={192} src={directoryImage(pharmacy.photo_url)} alt="" decoding="async" onError={() => setFailed(true)} /> : initials}
    </span>;
}

export default function MedicineSearchMap({ pharmacies, words, localizedName, onUnavailable, fitAll, highlightRef, referenceMode = false,
    picking, searchPin, onChoosePoint, onCancelPoint, preferNearest = false, governorate, city, focusedPharmacyId, profileMode = false }) {
    const host = useRef(null);
    const previousPins = useRef(new Set());
    const mapHost = useRef(null);
    const vector = useRef(null);
    const controls = useRef(null);
    const choosing = useRef(picking);
    choosing.current = picking;
    const hoverTimer = useRef(null);
    const pinned = useRef(false);
    const activeMarker = useRef(null);
    const activeCoordinates = useRef(null);
    const focusPharmacy = useRef(null);
    const [anchor, setAnchor] = useState(null);
    const [selection, setSelection] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    const [ready, setReady] = useState(false);
    const [pointInvalid, setPointInvalid] = useState(false);
    const ar = document.documentElement.lang === 'ar';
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
            map = L.map(canvas, { zoomControl: !referenceMode, maxZoom: 19, scrollWheelZoom: false, touchZoom: true, keyboard: true, zoomAnimation: false, zoomSnap: referenceMode ? 0 : 0.25 });
        } catch {
            onUnavailable();
            return;
        }
        const layers = L.layerGroup().addTo(map);
        const canHover = window.matchMedia('(hover: hover)').matches;
        const markers = new Map();
        const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
        let hoverFlightTimer;
        let flyToHoveredPharmacy;
        let hoverFlightActive = false;
        let highlightedPharmacy = null;

        function cancelHoverFlight() {
            window.clearTimeout(hoverFlightTimer);
            if (flyToHoveredPharmacy) map.off('moveend', flyToHoveredPharmacy);
            flyToHoveredPharmacy = null;
            if (hoverFlightActive) map.stop();
            hoverFlightActive = false;
        }

        function travelToPharmacy(coordinates, onArrival) {
            const zoom = map.getZoom();
            const destinationZoom = Math.max(14.6, Math.min(16.5, zoom));
            if (map.getCenter().equals(coordinates) && zoom === destinationZoom) {
                onArrival?.();
                return;
            }
            if (reducedMotion.matches) {
                map.setView(coordinates, destinationZoom, { animate: false });
                onArrival?.();
                return;
            }
            hoverFlightActive = true;
            flyToHoveredPharmacy = () => {
                flyToHoveredPharmacy = null;
                hoverFlightActive = false;
                onArrival?.();
            };
            map.once('moveend', flyToHoveredPharmacy);
            map.flyTo(coordinates, destinationZoom, { duration: .55 });
        }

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
            if (choosing.current) return;
            cancelHoverFlight();
            const focused = document.activeElement === markers.get(item.id)?.getElement();
            map.setView(item.coordinates, Math.max(map.getZoom(), 17), { animate: false });
            const marker = markers.get(item.id);
            openDetails(items, item, marker, true);
            if (focused) marker?.getElement()?.focus({ preventScroll: true });
        }
        focusPharmacy.current = zoomToPharmacy;

        function zoomToCluster(items, marker) {
            if (choosing.current) return;
            cancelHoverFlight();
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

        const results = host.current.closest('.reference-search-results');
        let linkedCards = [];
        function clearCards() {
            for (const card of linkedCards) card.classList.remove('map-linked');
            linkedCards = [];
        }

        const markerGroups = new Map();
        const symbol = document.createElement('template');
        if (referenceMode) symbol.innerHTML = pharmacyMapSymbol;
        function renderMarkers() {
            const groups = [];
            for (const item of pharmacies) {
                const point = map.project(item.coordinates);
                const group = groups.find(candidate => candidate.point.distanceTo(point) < (referenceMode ? 30 : 50));
                if (group) group.items.push(item);
                else groups.push({ point, items: [item] });
            }
            // Leaflet projects existing markers itself. Keep their focus and listeners
            // when a zoom splits a different cluster.
            const next = new Map(groups.map(({ items }) => [items.map(item => item.id).sort((a, b) => a - b).join(','), items]));
            for (const [key, marker] of markerGroups) {
                if (next.has(key)) continue;
                layers.removeLayer(marker);
                markerGroups.delete(key);
                clearCards();
            }
            const prior = previousPins.current;
            if (next.size) previousPins.current = new Set(next.keys());
            const bounds = map.getBounds();
            let arrivals = 0;
            for (const [key, items] of next) {
                if (markerGroups.has(key)) continue;
                const multi = items.length > 1;
                const coordinates = items[0].coordinates;
                const name = multi ? words.cluster(items.length) : localizedName(items[0]);
                const art = document.createElement(multi || referenceMode ? 'span' : 'img');
                if (multi) art.textContent = items.length;
                else if (referenceMode) {
                    art.className = 'reference-search-pin';
                    art.append(symbol.content.cloneNode(true));
                }
                else { art.src = heroPin; art.alt = ''; }
                if (referenceMode && !prior.has(key) && arrivals < 18 && bounds.contains(coordinates)) {
                    art.classList.add('pin-arrival');
                    art.style.animationDelay = Math.min(90, arrivals++ * 12) + 'ms';
                }
                const marker = L.marker(coordinates, {
                    icon: L.divIcon({ html: art, className: 'medicine-map-pin' + (multi ? ' medicine-map-cluster' : ''),
                        iconSize: multi || referenceMode ? [34, 34] : [36, 36], iconAnchor: multi || referenceMode ? [17, 17] : [18, 36] }),
                    alt: name, title: name, autoPanOnFocus: false,
                }).addTo(layers);
                markerGroups.set(key, marker);
                marker.getElement()?.setAttribute('aria-label', name);
                if (items.some(item => item.id === highlightedPharmacy)) marker.getElement()?.classList.add('reference-highlight');
                for (const item of items) markers.set(item.id, marker);
                function activate() {
                    if (multi) zoomToCluster(items, marker);
                    else zoomToPharmacy(items[0]);
                }
                if (results) {
                    const pin = marker.getElement();
                    const showCards = () => {
                        clearCards();
                        const ids = new Set(items.map(item => String(item.id)));
                        for (const card of results.querySelectorAll('[data-offer-id]')) {
                            if (!ids.has(card.dataset.offerId)) continue;
                            card.classList.add('map-linked');
                            linkedCards.push(card);
                        }
                    };
                    if (canHover) {
                        pin.addEventListener('pointerenter', showCards);
                        pin.addEventListener('pointerleave', clearCards);
                    }
                    pin.addEventListener('focus', showCards);
                    pin.addEventListener('blur', clearCards);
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
        let lastFit;
        function fitReference() {
            if (profileMode && pharmacies.length) {
                const zoom = Math.log2(13300 * 1.05 * 360 / map.options.crs.scale(0));
                map.setView(pharmacies[0].coordinates, zoom, { animate: false });
                return;
            }
            if (preferNearest && pharmacies.length) {
                map.setView(pharmacies[0].coordinates, 14.6, { animate: false });
                return;
            }
            if (!pharmacies.length) {
                if (searchPin && !city && !governorate) {
                    map.setView([searchPin.latitude, searchPin.longitude], 13, { animate: false });
                    return;
                }
                const tourCenter = cityViews[(city || governorate)?.toLowerCase()]?.center;
                const region = places[governorate] ?? Object.values(places).find(place => place.cities.includes(city));
                const center = tourCenter ? [tourCenter[1], tourCenter[0]] : region?.center;
                map.setView(center ?? [31.2, 36], tourCenter ? 13.5 : region ? 9 : 8.1, { animate: false });
                return;
            }
            const bounds = L.bounds(pharmacies.map(item => map.project(item.coordinates, 0)));
            const { x: width, y: height } = map.getSize();
            const span = bounds.getSize();
            const worldPixelsPerDegree = map.options.crs.scale(0) / 360;
            const scale = Math.min((width - 75) / Math.max(span.x, .009 * worldPixelsPerDegree),
                (height - 98) / Math.max(span.y, .008 * worldPixelsPerDegree));
            map.setView(map.unproject(bounds.getCenter(), 0), Math.min(15.5, Math.log2(Math.max(1, scale))), { animate: false });
        }

        function fit() {
            cancelHoverFlight();
            if (referenceMode) {
                if (choosing.current && lastFit) return;
                fitReference();
                lastFit = { center: map.getCenter(), zoom: map.getZoom() };
                return;
            }
            if (!initial.length) { map.setView([31.25, 36], 7.5, { animate: false }); return; }
            map.fitBounds(L.latLngBounds(initial.map(item => item.coordinates)), { padding: [30, 42], maxZoom: 15, animate: false });
        }
        fit();
        if (!referenceMode) map.zoomControl.setPosition(document.documentElement.dir === 'rtl' ? 'topright' : 'topleft');
        controls.current = {
            fit,
            zoom: step => { cancelHoverFlight(); map.setZoom(map.getZoom() + step); },
            point() {
                const { lat: latitude, lng: longitude } = map.getCenter();
                if (latitude < 29 || latitude > 33.5 || longitude < 34.9 || longitude > 39.4) return null;
                return { latitude, longitude };
            },
            highlight(id) {
                if (id === highlightedPharmacy) return;
                highlightedPharmacy = id;
                host.current.querySelector('.reference-highlight')?.classList.remove('reference-highlight');
                const item = pharmacies.find(entry => entry.id === id);
                window.clearTimeout(hoverFlightTimer);
                if (!item || pinned.current || choosing.current) return;
                const marker = markers.get(id);
                marker?.getElement()?.classList.add('reference-highlight');
                if (referenceMode) {
                    if (map.getZoom() >= 14 && !marker?.getElement()?.classList.contains('medicine-map-cluster') && map.getBounds().pad(-.15).contains(item.coordinates)) return;
                    hoverFlightTimer = window.setTimeout(() => {
                        if (pinned.current || choosing.current) return;
                        cancelHoverFlight();
                        travelToPharmacy(item.coordinates);
                    }, 170);
                } else if (!map.getBounds().pad(-.15).contains(item.coordinates)) {
                    map.panTo(item.coordinates, { animate: !reducedMotion.matches, duration: .3 });
                }
            },
            reveal(id) {
                const item = pharmacies.find(entry => entry.id === id);
                if (!item || choosing.current) return;
                cancelHoverFlight();
                closeDetails();
                highlightedPharmacy = id;
                markers.get(id)?.getElement()?.classList.add('reference-highlight');
                travelToPharmacy(item.coordinates, () => openDetails([item], item, markers.get(id), true));
            },
            cancelHoverFlight,
        };
        map.on('zoomend', () => { closeDetails(); renderMarkers(); });
        map.on('move', () => {
            if (activeCoordinates.current) locate(activeCoordinates.current);
        });
        map.on('click', () => closeDetails());
        map.on('dragstart', cancelHoverFlight);
        if (searchPin) L.circleMarker([searchPin.latitude, searchPin.longitude], {
            radius: 7, fillColor: '#287ac2', fillOpacity: 1, color: '#fff', weight: 2, interactive: false,
        }).addTo(map);
        renderMarkers();

        let pinchDelta = 0;
        let lastPinchAt = 0;
        function zoomWithTrackpad(event) {
            if (!event.ctrlKey || event.deltaY === 0) return;
            event.preventDefault();
            cancelHoverFlight();
            const now = performance.now();
            if (now - lastPinchAt > 160) pinchDelta = 0;
            lastPinchAt = now;
            pinchDelta += L.DomEvent.getWheelDelta(event);
            if (Math.abs(pinchDelta) < 30) return;
            map.setZoomAround(map.mouseEventToContainerPoint(event), map.getZoom() + Math.sign(pinchDelta));
            pinchDelta = 0;
        }
        canvas.addEventListener('wheel', zoomWithTrackpad, { passive: false });

        if (referenceMode) map.attributionControl.setPrefix(false);
        const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19, updateWhenZooming: false, updateWhenIdle: true,
        });
        let disposed = false;
        let paintVector;
        let moving = false;
        let rasterReady = false;
        let receivedTile = false;
        let tileFailed = false;
        let hasRaster = false;
        const section = host.current;

        let paintFrame;
        function queuePaint() {
            if (paintFrame != null) return;
            paintFrame = requestAnimationFrame(() => {
                paintFrame = null;
                if (!disposed && section.hasAttribute('data-live-vector')) paintVector?.();
            });
        }
        function updateMapLayer() {
            const showVector = Boolean(paintVector && (moving || !rasterReady));
            if (section.hasAttribute('data-live-vector') !== showVector) section.toggleAttribute('data-live-vector', showVector);
            if (showVector) queuePaint();
        }

        map.on('movestart', () => {
            moving = true;
            updateMapLayer();
        });
        map.on('moveend', () => {
            moving = false;
            updateMapLayer();
        });
        map.on('move resize', () => {
            if (section.hasAttribute('data-live-vector')) queuePaint();
        });
        const mapCamera = { deferDistricts: true, getCenter: () => map.getCenter(), getZoom: () => map.getZoom() - 1, isEasing: () => moving };
        if (referenceMode) createTourPainter(section, vector.current, mapCamera, () => document.documentElement.lang,
            () => !disposed && section.hasAttribute('data-live-vector')).then(paint => {
            if (disposed) return;
            paintVector = paint;
            map.attributionControl.addAttribution('<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a>');
            updateMapLayer();
            setReady(true);
        }).catch(() => {});
        const themeObserver = new MutationObserver(updateMapLayer);
        themeObserver.observe(document.documentElement, { attributeFilter: ['data-customer-theme'] });
        const timeout = window.setTimeout(() => { if (!hasRaster && !paintVector) onUnavailable(); }, 8000);
        tiles.on('loading', () => {
            rasterReady = false;
            receivedTile = false;
            tileFailed = false;
            updateMapLayer();
        });
        tiles.on('tileerror', () => { tileFailed = true; });
        tiles.on('tileload', () => {
            receivedTile = true;
            hasRaster = true;
            setReady(true);
        });
        tiles.on('load', () => {
            rasterReady = receivedTile && !tileFailed;
            updateMapLayer();
        });
        // A card opens on the country view and immediately flies to the selected
        // pharmacy. Use the existing vector layer until the final tile grid is known.
        let tileFallback;
        function startTiles() {
            if (disposed || map.hasLayer(tiles)) return;
            clearTimeout(tileFallback);
            map.off('moveend', startTiles);
            tiles.addTo(map);
        }
        if (referenceMode && focusedPharmacyId != null) {
            map.once('moveend', startTiles);
            tileFallback = setTimeout(startTiles, 1200);
        } else startTiles();
        const resize = new ResizeObserver(() => {
            const size = map.getSize();
            if (canvas.clientWidth === size.x && canvas.clientHeight === size.y) return;
            const shouldRefit = lastFit && map.getZoom() === lastFit.zoom && map.getCenter().equals(lastFit.center);
            map.invalidateSize({ pan: Boolean(lastFit) });
            if (shouldRefit) fit();
        });
        resize.observe(host.current);
        return () => {
            clearCards();
            disposed = true;
            clearTimeout(tileFallback);
            map.off('moveend', startTiles);
            cancelAnimationFrame(paintFrame);
            cancelHoverFlight();
            section.removeAttribute('data-live-vector');
            controls.current = null;
            themeObserver.disconnect();
            focusPharmacy.current = null;
            window.clearTimeout(hoverTimer.current);
            window.clearTimeout(timeout);
            resize.disconnect();
            canvas.removeEventListener('wheel', zoomWithTrackpad);
            map.stop();
            map.remove();
        };
    }, [pharmacies, words, localizedName, onUnavailable, fitAll, referenceMode, searchPin, preferNearest, governorate, city, profileMode]);
    useImperativeHandle(highlightRef, () => id => controls.current?.highlight(id), []);
    useEffect(() => {
        if (ready && focusedPharmacyId != null) controls.current?.reveal(focusedPharmacyId);
    }, [ready, focusedPharmacyId]);
    useEffect(() => {
        if (!picking) return;
        controls.current?.cancelHoverFlight();
        const frame = requestAnimationFrame(() => {
            const bounds = host.current.getBoundingClientRect();
            const overflow = bounds.top + bounds.height / 2 + 32 - window.innerHeight;
            if (overflow > 0) window.scrollBy({ top: overflow, behavior: 'instant' });
        });
        return () => cancelAnimationFrame(frame);
    }, [picking]);

    return <section className="medicine-map" ref={host} aria-label={words.mapLabel} aria-busy={!ready}>
        {referenceMode && <canvas className="reference-search-vector" ref={vector} aria-hidden="true" />}
        <div className="medicine-map-canvas" ref={mapHost} dir="ltr" />
        {referenceMode && <div className="reference-map-search-controls">
            <button type="button" aria-label={document.documentElement.lang === 'ar' ? 'تكبير' : 'Zoom in'} onClick={() => controls.current?.zoom(1)}>+</button>
            <button type="button" aria-label={document.documentElement.lang === 'ar' ? 'تصغير' : 'Zoom out'} onClick={() => controls.current?.zoom(-1)}>−</button>
            {focusedPharmacyId != null && !picking && <button type="button" className="map-recenter"
                aria-label={ar ? 'العودة للصيدلية المحددة' : 'Return to selected pharmacy'}
                onClick={() => controls.current?.reveal(focusedPharmacyId)}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" fill="currentColor" />
                    <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                </svg>
            </button>}
            <button type="button" aria-label={profileMode ? (ar ? 'إعادة ضبط الخريطة' : 'Reset map') : undefined}
                onClick={() => controls.current?.fit()}>{profileMode ? '↺' : (ar ? 'عرض الكل' : 'Fit results')}</button>
        </div>}
        {!ready && <p className="medicine-map-loading" role="status">{words.mapLoading}</p>}
        {picking && <><span className="reference-picker-cross" aria-hidden="true" />
            <div className="reference-picker-actions">
                <small role="status">{pointInvalid ? (ar ? 'اختر موقعًا داخل الأردن.' : 'Choose a location within Jordan.') :
                    (ar ? 'حرّك الخريطة إلى موقعك.' : 'Move the map to your location.')}</small>
                <button type="button" className="button primary" onClick={() => {
                    const point = controls.current?.point();
                    if (point) { setPointInvalid(false); onChoosePoint(point); }
                    else setPointInvalid(true);
                }}>{ar ? 'استخدم هذه النقطة' : 'Use this point'}</button>
                <button type="button" className="button secondary" onClick={() => { setPointInvalid(false); onCancelPoint(); }}>
                    {ar ? 'إلغاء' : 'Cancel'}</button>
            </div>
        </>}
        {!picking && pharmacy && anchor && <div className={'medicine-map-popup' + (anchor.below ? ' popup-below' : '')}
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
                    <p className="medicine-meta">{cityLabel(pharmacy.city, ar ? 'ar' : 'en')}{pharmacy.distance_km !== null && <> · {pharmacy.distance_km} {words.km}</>}</p>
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
