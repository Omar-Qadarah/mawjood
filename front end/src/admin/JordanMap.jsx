import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import boundaries from './jordan-boundaries.json';
import { Icon } from './ui';

const governorateNames = { "Ma'an": 'Maan', Tafilah: 'Tafileh' };
const regionName = (feature) => governorateNames[feature.properties.shapeName] ?? feature.properties.shapeName;

const regionStyle = { color: '#fff', weight: 1.5, fillColor: '#d5e6e2', fillOpacity: 1 };
const governorates = boundaries.features.map(regionName).sort();

export function JordanMap({ sites, customers, completed, completedByGovernorate, periodLabel, selected, onSelect, onSelectSite, selectedSiteId }) {
    const host = useRef(null);
    const instance = useRef(null);
    const tooltipElement = useRef(null);
    const [tooltip, setTooltip] = useState(null);
    const regionSites = selected ? (sites ?? []).filter((site) => site.governorate === selected) : sites ?? [];
    const ownerView = Boolean(onSelectSite);
    const scope = selected || 'Jordan';

    function directoryLink(section, status) {
        const filters = new URLSearchParams();
        if (selected) filters.set('governorate', selected);
        if (status) filters.set('status', status);
        return '#' + section + (filters.size ? '?' + filters : '');
    }
    const active = regionSites.filter((site) => site.status === 'active').length;
    const tooltipSites = tooltip ? (sites ?? []).filter((site) => site.governorate === tooltip.name) : [];
    const tooltipCompleted = tooltip ? completedByGovernorate?.[tooltip.name] : undefined;

    function selectRegion(name) {
        setTooltip(null);
        onSelect(name);
    }

    useEffect(() => {
        if (!tooltip || !tooltipElement.current) return;

        const element = tooltipElement.current;
        const bounds = element.parentElement.getBoundingClientRect();
        const x = Math.max(6, Math.min(tooltip.x - bounds.left + 12, bounds.width - element.offsetWidth - 6));
        const y = Math.max(6, Math.min(tooltip.y - bounds.top + 12, bounds.height - element.offsetHeight - 6));
        element.style.left = x + 'px';
        element.style.top = y + 'px';
    }, [tooltip, sites, tooltipCompleted, periodLabel]);
    useEffect(() => {
        const map = L.map(host.current, {
            attributionControl: false,
            zoomControl: false,
            dragging: false,
            scrollWheelZoom: false,
            touchZoom: false,
            doubleClickZoom: false,
            boxZoom: false,
            keyboard: false,
            zoomSnap: 0.25,
            minZoom: 5,
        });
        const regions = L.geoJSON(boundaries, {
            style: regionStyle,
            onEachFeature(feature, layer) {
                const name = regionName(feature);
                function toggleRegion() {
                    const pressed = layer.getElement().getAttribute('aria-pressed') === 'true';
                    selectRegion(pressed ? '' : name);
                }

                layer.on('click', toggleRegion);
                layer.on('add', () => {
                    const element = layer.getElement();
                    element.setAttribute('tabindex', '0');
                    element.setAttribute('role', 'button');
                    element.setAttribute('aria-pressed', 'false');
                    element.setAttribute('aria-label', name + ' governorate');
                    element.classList.add('jordan-map-region');
                    element.addEventListener('pointermove', (event) => {
                        if (event.pointerType !== 'touch') {
                            setTooltip({ name, x: event.clientX, y: event.clientY });
                        }
                    });
                    element.addEventListener('pointerleave', () => setTooltip(null));
                    element.addEventListener('focus', () => {
                        const bounds = element.getBoundingClientRect();
                        setTooltip({ name, x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 });
                    });
                    element.addEventListener('blur', () => setTooltip(null));
                    element.addEventListener('keydown', (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            toggleRegion();
                        }
                    });
                });
            },
        }).addTo(map);
        const container = host.current;
        const bounds = regions.getBounds();
        let width = container.clientWidth;
        let height = container.clientHeight;
        map.fitBounds(bounds, { padding: [12, 12] });
        const resize = new ResizeObserver(() => {
            const nextWidth = container.clientWidth;
            const nextHeight = container.clientHeight;
            if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return;

            width = nextWidth;
            height = nextHeight;
            map.invalidateSize({ pan: false });
            map.fitBounds(bounds, { padding: [12, 12], animate: false });
        });
        resize.observe(container);
        instance.current = regions;

        return () => {
            resize.disconnect();
            instance.current = null;
            map.remove();
        };
    }, [onSelect]);

    useEffect(() => {
        instance.current?.eachLayer((layer) => {
            const name = regionName(layer.feature);
            const element = layer.getElement();
            element.setAttribute('aria-pressed', String(name === selected));
            element.dataset.hasSites = String((sites ?? []).some((site) => site.governorate === name));
        });
    }, [selected, sites]);

    const title = ownerView ? 'Your pharmacies in Jordan' : 'Pharmacy sites in Jordan';
    return <section className="panel map-card" aria-label={title}>
        <header className="panel-header"><div><h2>{title}</h2><p>{ownerView ? 'Select a governorate to find your pharmacies' : 'Explore by governorate'}</p></div><span className="map-symbol"><Icon name="location" /></span></header>
        <div className="jordan-map-figure">
            <div className="jordan-map" ref={host} aria-label="Interactive map of Jordan" />
            {tooltip && <div className="jordan-map-tooltip" ref={tooltipElement} aria-hidden="true">
                <strong>{tooltip.name}</strong>
                <span>{sites ? tooltipSites.length : '—'} {tooltipSites.length === 1 ? 'pharmacy' : 'pharmacies'}</span>
                {!ownerView && <span>{tooltipCompleted?.toLocaleString() ?? '—'} completed {tooltipCompleted === 1 ? 'reservation' : 'reservations'} · {periodLabel}</span>}
            </div>}
        </div>
        <label className="jordan-map-filter">
            Governorate
            <select value={selected} onChange={(event) => selectRegion(event.target.value)}>
                <option value="">All governorates</option>
                {governorates.map((name) => <option key={name}>{name}</option>)}
            </select>
        </label>
        <div className="map-info" aria-live="polite">
            <div className="map-info-head">
                <strong>{scope}</strong>
                {selected && <button type="button" className="text-button" onClick={() => selectRegion('')}>Clear filter</button>}
            </div>
            {ownerView ? <>
                <dl className="map-insights">
                    <div><dt>Your pharmacies</dt><dd>{regionSites.length}</dd></div>
                    <div><dt>Active pharmacies</dt><dd>{active}</dd></div>
                </dl>
                {selected && (regionSites.length ? <ul className="owner-map-sites">
                    {regionSites.map((site) => <li key={site.id}>
                        <button className="text-button" type="button" aria-pressed={site.id === selectedSiteId} onClick={() => onSelectSite(site)}>{site.name_en}</button>
                    </li>)}
                </ul> : <p className="owner-map-empty">You don’t have a pharmacy in this governorate.</p>)}
            </> : <dl className="map-insights">
                <div className="map-insight-link"><dt><a href={directoryLink('pharmacies')} aria-label={'Total pharmacies in ' + scope}>
                    Total pharmacies <Icon name="arrow" size={13} />
                </a></dt><dd>{sites ? regionSites.length : '—'}</dd></div>
                <div className="map-insight-link"><dt><a href={directoryLink('pharmacies', 'active')} aria-label={'Active pharmacies in ' + scope}>
                    Active pharmacies <Icon name="arrow" size={13} />
                </a></dt><dd>{sites ? active : '—'}</dd></div>
                <div className="map-insight-link"><dt><a href={directoryLink('reservations', 'completed')} aria-label={'Completed reservations in ' + scope}>
                    Completed reservations <Icon name="arrow" size={13} />
                </a></dt><dd>{completed?.toLocaleString() ?? '—'}<small>{periodLabel}</small></dd></div>
                <div><dt>Customers who reserved</dt>
                    <dd>{customers?.toLocaleString() ?? '—'}<small>{periodLabel}</small></dd></div>
            </dl>}
        </div>
        <a className="map-credit" href="https://www.geoboundaries.org/api/current/gbOpen/JOR/ADM1/" target="_blank" rel="noreferrer">Boundaries: geoBoundaries / Wikimedia</a>
    </section>;
}

export function LocationPicker({ coordinates, governorate, center, onChange, labels }) {
    const host = useRef(null);
    const mapRef = useRef(null);
    const markerRef = useRef(null);

    function place({ lat, lng }) {
        if (lat >= 29 && lat <= 33.5 && lng >= 34.9 && lng <= 39.4) {
            onChange({ latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) });
        }
    }

    useEffect(() => {
        const map = L.map(host.current, { scrollWheelZoom: false, zoomAnimation: false }).setView([31.25, 36.4], 7);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
        L.geoJSON(boundaries, { interactive: false, style: { color: '#348578', weight: 1, fillOpacity: 0 } }).addTo(map);
        map.on('click', ({ latlng }) => place(latlng));
        mapRef.current = map;
        const frame = requestAnimationFrame(() => map.invalidateSize({ pan: false }));
        return () => {
            cancelAnimationFrame(frame);
            map.stop();
            map.remove();
            mapRef.current = null;
            markerRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (center) mapRef.current?.setView(center, 12, { animate: false });
    }, [governorate, center]);

    useEffect(() => {
        const map = mapRef.current;
        if (!coordinates || !map) return;
        const point = [coordinates.latitude, coordinates.longitude];
        if (!markerRef.current) {
            markerRef.current = L.circleMarker(point, { radius: 9, color: '#fff', weight: 3, fillColor: '#116b5c', fillOpacity: 1 }).addTo(map);
            map.setView(point, 13, { animate: false });
        }
        markerRef.current.setLatLng(point);
    }, [coordinates]);

    return <fieldset className="wide fieldset"><legend>{labels?.legend ?? 'Map location'}</legend>
        <div className="location-picker" ref={host} aria-label={labels?.map ?? 'Select a pharmacy location on the map'} />
        <div className="location-actions">
            <button className="button secondary" type="button" onClick={() => place(mapRef.current.getCenter())}>{labels?.center ?? 'Use map center'}</button>
            <span role="status">{coordinates ? (labels?.placed ?? 'Pharmacy pin placed.') : (labels?.empty ?? 'Click the map or use its center to place a pin.')}</span>
        </div>
    </fieldset>;
}
