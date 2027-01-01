import { useEffect, useRef, useState } from 'react';
import { HeroCamera } from './customerTourCamera';
import { createTourPainter, projectLatitude, radians } from './customerTourPainter';
import CustomerTourPin from './CustomerTourPin';

const flight = { duration: 2970, curve: 1.42, easing: t => t * t * (3 - 2 * t), essential: false };

function cameraTarget(city, pharmacy, pharmacies, scene, panel, card, language) {
    const map = scene.getBoundingClientRect();
    const inset = panel.getBoundingClientRect();
    const [latitude] = city.point;
    const [south, west, north, east] = city.bounds;
    const w = scene.clientWidth;
    const h = scene.clientHeight;
    let left = 10, right = w - 10, top = 10;
    const tour = card.getBoundingClientRect();
    const bottom = Math.min(h - 12, tour.top - map.top - 6);
    if (w <= 809) top = Math.max(top, inset.bottom - map.top + 8);
    else if (language === 'ar') right = Math.min(right, inset.left - map.left - 9);
    else left = Math.max(left, inset.right - map.left + 9);
    const compact = east - west < .008 && north - south < .006;
    const spanX = compact ? .008 : east - west;
    const spanY = compact ? projectLatitude(latitude - .003) - projectLatitude(latitude + .003) : projectLatitude(south) - projectLatitude(north);
    const scale = Math.min(512 * 2 ** 14.5 / 360, Math.max(60, right - left - 50) / spanX, Math.max(65, bottom - top - 34) / spanY);
    // Leave the tour framing intact when a pin already fits outside the overlays.
    const middleY = (projectLatitude(south) + projectLatitude(north)) / 2;
    const middleX = (west + east) / 2;
    const positions = pharmacies.map(({ coordinates: [lat, lng] }) => {
        const x = (left + right) / 2 + (lng - middleX) * scale;
        const y = (top + bottom + 25) / 2 + (projectLatitude(lat) - middleY) * scale;
        return { x, y };
    });
    const hasVisiblePin = positions.some(({ x, y }) => x >= left + 22 && x <= right - 22
        && y >= Math.max(75, top + 22) && y <= bottom - 22);
    const behindCard = w > 809 && positions.some(({ x, y }) =>
        x + 22 > tour.left - map.left && x - 22 < tour.right - map.left
        && y + 22 > tour.top - map.top && y - 22 < tour.bottom - map.top);
    const target = pharmacy ?? (hasVisiblePin && !behindCard ? null : pharmacies[0]);
    const longitude = target ? target.coordinates[1] : middleX;
    const centerY = target ? projectLatitude(target.coordinates[0]) : middleY;
    const y = centerY + (h - top - bottom - 25) / (2 * scale);
    return { center: [longitude + (w - left - right) / (2 * scale), Math.atan(Math.sinh(-y * radians)) / radians],
        zoom: Math.log2(scale * 360 / 512) };
}

export default function CustomerHomeMap({ city, pharmacies, language, theme, playing, manualCity, onArrival, selection, onSelect, onPinFocus, onError }) {
    const scene = useRef(null);
    const canvas = useRef(null);
    const renderer = useRef(null);
    const latest = useRef({});
    const [frame, setFrame] = useState(null);
    // Removing a focused pin during a flight can skip the browser blur event.
    useEffect(() => {
        if (!frame) onPinFocus(false);
    }, [frame, onPinFocus]);
    const selected = pharmacies.find(pharmacy => pharmacy.id === selection);
    const pointsKey = pharmacies.map(item => item.coordinates.join(',')).join(';');
    latest.current = { city, selected, pharmacies, pointsKey, language, theme, playing, manualCity, onArrival, onError };
    useEffect(() => {
        const map = scene.current;
        const hero = map.parentElement;
        const panel = hero.querySelector('.reference-hero-copy');
        const card = hero.querySelector('.reference-map-tour');
        const camera = new HeroCamera();
        const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
        let renderedPoints, disposed = false, observer, paint, goal, destination, focusedPharmacy, arrived = false, stopped = false, previousPlaying;
        function project() {
            const center = camera.getCenter();
            const scale = 512 * 2 ** camera.getZoom() / 360;
            return { x: map.clientWidth / 2 - center.lng * scale, y: map.clientHeight / 2 - projectLatitude(center.lat) * scale, scale };
        }
        function arrival() {
            if (!goal || disposed) return;
            const center = camera.getCenter();
            if (Math.abs(center.lng - goal.center[0]) > .000001 || Math.abs(center.lat - goal.center[1]) > .000001 ||
                Math.abs(camera.getZoom() - goal.zoom) > .001) return;
            setFrame({ ...project(), city: destination });
            if (!arrived && focusedPharmacy === undefined) {
                latest.current.onArrival(destination);
                arrived = true;
            }
        }
        function sync(resize = false) {
            if (!paint || !map.clientWidth || disposed) return;
            const model = latest.current;
            const changesCity = destination !== model.city.id;
            const changesPharmacy = focusedPharmacy !== model.selected?.id;
            if (destination && changesCity && !model.playing && !model.manualCity && !reducedMotion.matches) return;
            if (resize || changesCity || changesPharmacy || renderedPoints !== model.pointsKey) {
                const next = cameraTarget(model.city, model.selected, model.pharmacies, map, panel, card, model.language);
                const sameView = goal && next.zoom === goal.zoom && next.center.every((value, i) => value === goal.center[i]);
                renderedPoints = model.pointsKey;
                if (sameView && !resize && !changesCity && !changesPharmacy) {
                    paint();
                    return;
                }
                const animate = destination !== undefined && !sameView && !resize && !reducedMotion.matches
                    && (changesCity || changesPharmacy || camera.isEasing());
                goal = null;
                camera.stop();
                if (resize) camera.transform.resize(map.clientWidth, map.clientHeight);
                if (changesCity || changesPharmacy) {
                    arrived = false;
                    model.onArrival(null);
                }
                destination = model.city.id;
                focusedPharmacy = model.selected?.id;
                previousPlaying = model.playing;
                goal = next;
                stopped = false;
                setFrame(null);
                if (animate) camera.flyTo({ ...goal, ...flight });
                else { camera.jumpTo(goal); arrival(); }
            } else if (previousPlaying !== model.playing) {
                previousPlaying = model.playing;
                if (!model.playing && camera.isEasing()) { stopped = true; camera.stop(); }
                else if (model.playing && stopped) { stopped = false; camera.flyTo({ ...goal, ...flight }); }
            }
            paint();
        }
        createTourPainter(map, canvas.current, camera, () => latest.current.language, () => !disposed).then(draw => {
            if (disposed) return;
            paint = draw;
            camera.on('move', paint);
            camera.on('moveend', arrival);
            renderer.current = sync;
            sync(true);
            observer = new ResizeObserver(() => sync(true));
            observer.observe(map);
            observer.observe(panel);
            reducedMotion.addEventListener('change', refreshLayout);
        }).catch(() => { if (!disposed) latest.current.onError(); });
        function refreshLayout() { sync(true); }
        return () => {
            disposed = true;
            renderer.current = null;
            camera.off('moveend', arrival);
            if (paint) camera.off('move', paint);
            camera.stop();
            observer?.disconnect();
            reducedMotion.removeEventListener('change', refreshLayout);
        };
    }, []);
    useEffect(() => { renderer.current?.(true); }, [language]);
    useEffect(() => { renderer.current?.(); }, [city, selected, pointsKey, playing, manualCity, theme]);

    const pins = frame?.city === city.id ? pharmacies.flatMap(pharmacy => {
        const [latitude, longitude] = pharmacy.coordinates ?? [];
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
        const x = frame.x + longitude * frame.scale;
        const y = frame.y + projectLatitude(latitude) * frame.scale;
        return x > 20 && x < scene.current.clientWidth - 20 && y > 75 && y < scene.current.clientHeight - 28 ? [{ pharmacy, x, y }] : [];
    }) : [];
    const active = pins.find(pin => pin.pharmacy.id === selection);
    return <div className="reference-home-map" ref={scene} role="region" aria-label={language === 'ar' ? 'خريطة المدن' : 'City map'}>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="reference-tour-pins" onFocus={() => onPinFocus(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) onPinFocus(false); }}>
            {pins.map(({ pharmacy, x, y }, index) => <CustomerTourPin key={pharmacy.id} {...{ pharmacy, language, x, y, index }}
                selected={pharmacy.id === selection} onSelect={() => onSelect(pharmacy.id === selection ? null : pharmacy.id)} />)}
        </div>
        {active && <a className="reference-tour-map-link" style={{ left: active.x, top: active.y }}
            href={'/pharmacies/' + encodeURIComponent(active.pharmacy.id) + '?lang=' + language}>
            {language === 'ar' ? active.pharmacy.name_ar || active.pharmacy.name_en : active.pharmacy.name_en || active.pharmacy.name_ar}
        </a>}
        <div className="reference-map-credit" dir="ltr">
            <a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
        </div>
    </div>;
}
