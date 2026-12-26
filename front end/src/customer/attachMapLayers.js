import L from 'leaflet';
import { createTourPainter } from '../components/auth/customerTourPainter';

export default function attachMapLayers({ referenceMode, map, host, vector, setReady, onUnavailable, focusedPharmacyId }) {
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
    return () => {
        disposed = true;
        clearTimeout(tileFallback);
        map.off('moveend', startTiles);
        cancelAnimationFrame(paintFrame);
        section.removeAttribute('data-live-vector');
        themeObserver.disconnect();
        window.clearTimeout(timeout);
    };
}
