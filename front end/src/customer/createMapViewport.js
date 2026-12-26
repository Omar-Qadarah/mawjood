import L from 'leaflet';
import { places } from '../places';
import { cityViews } from '../components/auth/customerTourViews';

export default function createMapViewport({ pharmacies, map, fitAll, profileMode, preferNearest, searchPin, city, governorate,
    cancelHoverFlight, referenceMode, choosing }) {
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
    return { fit, get lastFit() { return lastFit; } };
}
