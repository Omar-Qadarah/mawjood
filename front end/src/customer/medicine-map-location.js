export function hasMapCoordinates({ coordinates }) {
    const [latitude, longitude] = coordinates ?? [];
    return Number.isFinite(latitude) && Number.isFinite(longitude)
        && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
        && (latitude !== 0 || longitude !== 0);
}

export function pharmacyDirectionsUrl(pharmacy) {
    const destination = hasMapCoordinates(pharmacy) ? pharmacy.coordinates.join(',')
        : [pharmacy.name_en || pharmacy.name_ar, pharmacy.address, pharmacy.city, 'Jordan'].filter(Boolean).join(', ');
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination);
}
