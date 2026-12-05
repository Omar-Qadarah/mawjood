import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export default function PharmacyMap({ pharmacies, selected, onSelect, label = 'Map of pharmacy results' }) {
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
            }).bindPopup(label).on('click', () => onSelect?.(pharmacy.id)).addTo(layer);
            markers.current.set(pharmacy.id, marker);
        }
        if (layer.getBounds().isValid()) map.current.fitBounds(layer.getBounds(), { padding: [32, 32], maxZoom: 14 });
        return () => layer.remove();
    }, [pharmacies, onSelect]);

    useEffect(() => {
        if (selected !== null) markers.current.get(selected)?.openPopup();
    }, [selected]);

    return <div ref={container} className="customer-directory-map" role="region" aria-label={label} />;
}
