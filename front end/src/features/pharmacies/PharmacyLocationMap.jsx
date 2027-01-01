import Toast from '../../components/Toast.jsx';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import boundaries from '../../admin/jordan-boundaries.json';
import { citiesByRegion, cityLabel, regionLabel } from './pharmacyData.js';
import { laravelSettings } from '../../services/laravel.js';

const jordan = [[29.15, 34.9], [33.38, 39.33]];
const regionCodes = { AM: 'Amman', IR: 'Irbid', AQ: 'Aqaba', AZ: 'Zarqa', MA: 'Mafraq', AJ: 'Ajloun', JA: 'Jerash', BA: 'Balqa', MD: 'Madaba', KA: 'Karak', MN: 'Maan', AT: 'Tafileh' };
const pin = L.divIcon({
    className: 'managed-map-pin', iconSize: [29, 36], iconAnchor: [14, 33],
    html: '<svg viewBox="0 0 28 36" aria-hidden="true"><path d="M14 34C11 29 2 20 2 13a12 12 0 1 1 24 0c0 7-9 16-12 21Z" fill="#19b566" stroke="#fff" stroke-width="1.5"/><circle cx="14" cy="13" r="4" fill="#fff"/></svg>',
});
let googleLoader;
function geocoder() {
    if (window.google?.maps?.Geocoder) return Promise.resolve(new window.google.maps.Geocoder());
    if (!googleLoader) {
        googleLoader = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            window.mawjoodPharmacyMapsReady = () => {
                delete window.mawjoodPharmacyMapsReady;
                resolve(new window.google.maps.Geocoder());
            };
            script.async = true;
            script.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({
                key: laravelSettings.googleMapsKey, callback: 'mawjoodPharmacyMapsReady', loading: 'async', region: 'JO', v: 'weekly',
            });
            script.onerror = () => { delete window.mawjoodPharmacyMapsReady; script.remove(); reject(new Error('Maps unavailable')); };
            document.head.append(script);
        }).catch(error => { googleLoader = undefined; throw error; });
    }
    return googleLoader;
}

function placeTerm(text) {
    return text.toLowerCase().replace(/[\u064b-\u065fـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/\s+/g, ' ').trim();
}

function includesPoint(ring, lat, lng) {
    let inside = false;
    for (let index = 0, last = ring.length - 1; index < ring.length; last = index++) {
        const [x, y] = ring[index], [x0, y0] = ring[last];
        if ((y > lat) !== (y0 > lat) && lng < (x0 - x) * (lat - y) / (y0 - y) + x) inside = !inside;
    }
    return inside;
}

function regionAt({ lat, lng }) {
    return boundaries.features.find(({ geometry }) => {
        const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
        return polygons.some(([outer, ...holes]) => includesPoint(outer, lat, lng) && !holes.some(hole => includesPoint(hole, lat, lng)));
    });
}

export default function PharmacyLocationMap({ language, theme, value, onLocation }) {
    const t = (ar,en) => language === 'ar' ? ar : en;
    const host = useRef(null);
    const map = useRef(null);
    const marker = useRef(null);
    const tiles = useRef(null);
    const latest = useRef(null);
    const request = useRef(0);
    const searchVersion = useRef(0);
    const [query, setQuery] = useState('');
    const [options, setOptions] = useState([]);
    const [failed, setFailed] = useState(false);
    const [notice, setNotice] = useState('');
    const [searching, setSearching] = useState(false);
    latest.current = { language, value, onLocation };
    const hasGoogle = Boolean(laravelSettings.googleMapsKey);

    async function setPoint(point, result) {
        const initial = latest.current;
        const token = ++request.current;
        const area = regionAt(point);
        const key = area && regionCodes[area.properties.shapeISO?.split('-')[1]];
        if (!key) {
            marker.current && initial.value.latitude && marker.current.setLatLng([initial.value.latitude, initial.value.longitude]);
            setNotice(initial.language === 'ar' ? 'اختر نقطة داخل الأردن.' : 'Choose a point inside Jordan.');
            return;
        }
        const coords = { latitude: point.lat.toFixed(6), longitude: point.lng.toFixed(6) };
        const fields = { ...coords, governorate: key };
        if (key !== initial.value.governorate) fields.city = '';
        initial.onLocation(fields);
        setNotice('');
        if (!hasGoogle) return;
        try {
            const match = result || (await (await geocoder()).geocode({ location: point, region: 'jo' })).results[0];
            if (!match || token !== request.current) return;
            const components = match.address_components || [];
            const town = components.find(item => item.types.includes('locality') || item.types.includes('administrative_area_level_2'));
            const city = citiesByRegion[key]?.cities.find(name => [town?.long_name, town?.short_name].includes(name) ||
                [town?.long_name, town?.short_name].includes(cityLabel(name, 'ar')));
            latest.current.onLocation({ ...(city ? { city } : {}), ...(match.formatted_address ? { address: match.formatted_address } : {}) });
        } catch { /* The selected coordinates are available with or without address lookup. */ }
    }

    useEffect(() => {
        const instance = L.map(host.current, { zoomControl: false, scrollWheelZoom: false, maxBounds: [[28,34],[34.5,40.5]], maxBoundsViscosity: .8 });
        const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(instance);
        layer.on('tileerror', () => setFailed(true));
        L.geoJSON(boundaries, { interactive: false, style: { color: '#8b968e', weight: 1, fillOpacity: 0 } }).addTo(instance);
        instance.on('click', event => { void setPoint(event.latlng); });
        map.current = instance;
        tiles.current = layer;
        const initially = latest.current.value;
        if (initially.latitude && initially.longitude) instance.setView([initially.latitude, initially.longitude], 13);
        else instance.fitBounds(jordan, { padding: [8,8] });
        const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
        observer.observe(host.current);
        return () => {
            searchVersion.current++;
            request.current++;
            observer.disconnect();
            instance.remove();
            map.current = null;
            marker.current = null;
        };
    }, []);

    useEffect(() => {
        if (!map.current || !value.latitude || !value.longitude) return;
        const point = [Number(value.latitude), Number(value.longitude)];
        if (!point.every(Number.isFinite)) return;
        if (marker.current) marker.current.setLatLng(point);
        else marker.current = L.marker(point, { icon: pin, draggable: true, title: t('موقع الصيدلية','Pharmacy location') })
            .on('dragend', event => { void setPoint(event.target.getLatLng()); }).addTo(map.current);
    }, [value.latitude, value.longitude]);

    function editQuery(text) {
        searchVersion.current++;
        setQuery(text);
        setOptions([]);
        setNotice('');
        setSearching(false);
    }

    async function search() {
        const term = query.trim();
        const normalized = placeTerm(term);
        if (!normalized || searching) return;
        const version = ++searchVersion.current;
        setOptions([]);
        setNotice('');
        if (hasGoogle) {
            setSearching(true);
            try {
                const { results } = await (await geocoder()).geocode({ address: term, componentRestrictions: { country: 'JO' } });
                if (version !== searchVersion.current) return;
                setOptions(results.map(result => ({ label: result.formatted_address, result })));
                return;
            } catch {
                if (version !== searchVersion.current) return;
                setNotice(t('تعذّر البحث بالعنوان. جرّب اسم المحافظة أو حدد النقطة على الخريطة.', 'Address search was unavailable. Try a governorate name or drop a pin.'));
            } finally {
                if (version === searchVersion.current) setSearching(false);
            }
        }
        const matches = Object.entries(citiesByRegion).flatMap(([region, info]) =>
            [...new Set([region, ...info.cities])].filter(name => [name, regionLabel(name, 'ar'), cityLabel(name, 'ar')]
                .some(label => placeTerm(label).includes(normalized)))
                .map(name => ({ label: cityLabel(name, language) + (name === region ? '' : ' · ' + regionLabel(region, language)), region, name, center: info.center })));
        setOptions(matches.slice(0, 8));
        if (!matches.length) setNotice(t('تعذّر العثور على المكان. حدّد نقطة على الخريطة أو أدخل الإحداثيات.', 'No place found. Drop a pin or enter the coordinates.'));
    }

    function choose(option) {
        setOptions([]);
        setQuery(option.label);
        if (option.result) {
            const location = option.result.geometry.location;
            map.current.setView(location.toJSON(), 16);
            void setPoint(location.toJSON(), option.result);
            return;
        }
        map.current.setView(option.center, 11);
        onLocation({ governorate: option.region, city: citiesByRegion[option.region].cities.includes(option.name) ? option.name : '' });
        setNotice(t('حدد موقع الصيدلية على الخريطة.', 'Drop a pin at the pharmacy location.'));
    }

    return <div className="managed-location-picker" data-theme={theme}>
        <div className="managed-place-search">
            <input type="search" value={query} aria-label={t('ابحث عن منطقة أو شارع', 'Search an area or street')} placeholder={t('ابحث عن منطقة أو شارع', 'Search an area or street')}
                onChange={event => editQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void search(); } }} />
            <button className="today-outline" type="button" onClick={search} disabled={searching}>{searching ? t('جارٍ البحث','Searching') : t('بحث','Search')}</button>
        </div>
        {!!options.length && <div className="managed-place-results">{options.map(option => <button type="button" key={option.label} onClick={() => choose(option)}>{option.label}</button>)}</div>}
        <div className="managed-location-map">
            <div ref={host} className="managed-leaflet" aria-label={t('خريطة موقع الصيدلية','Pharmacy location map')} />
            <div className="managed-map-tools">
                <button className="today-outline" type="button" onClick={() => map.current.zoomIn()} aria-label={t('تكبير الخريطة','Zoom in')}>+</button>
                <button className="today-outline" type="button" onClick={() => map.current.zoomOut()} aria-label={t('تصغير الخريطة','Zoom out')}>−</button>
                <button className="today-outline" type="button" onClick={() => map.current.fitBounds(jordan)} aria-label={t('إظهار الأردن','Fit Jordan')}>↺</button>
            </div>
        </div>
        {failed && <div className="managed-map-notice" role="status">{t('تعذّر تحميل بعض الشوارع. تقدر تحدد موقعك أو تدخل الإحداثيات.', 'Some streets could not load. You can drop a pin or enter coordinates.')}
            <button className="today-outline" type="button" onClick={() => { setFailed(false); tiles.current.redraw(); }}>{t('إعادة المحاولة','Try again')}</button></div>}
        {notice && <Toast tone="warning" onDismiss={() => setNotice('')}>{notice}</Toast>}
    </div>;
}
