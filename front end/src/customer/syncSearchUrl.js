export default function syncSearchUrl({ continuation, query, ignoreSavedLocation, searchPin, corrected, perPage, params,
    defaultPageSize, defaultFilters, filters }) {
    const url = new URL(window.location.href);
    for (const name of ['search', 'medicine_id', 'radius', 'governorate', 'city', 'insurer_id', 'no_insurance', 'in_stock', 'open_now', 'sort']) {
        const value = continuation && ['search', 'medicine_id'].includes(name) ? null : query.get(name);
        if (value === null) url.searchParams.delete(name);
        else url.searchParams.set(name, value);
    }
    if (ignoreSavedLocation && !searchPin) url.searchParams.set('location', 'none');
    else url.searchParams.delete('location');
    if (corrected) url.searchParams.set('smart_correction', '1');
    else url.searchParams.delete('smart_correction');
    url.searchParams.delete('catalog_view');
    url.searchParams.set('per_page', perPage);
    if (!continuation || params.has('per_page') || perPage !== defaultPageSize ||
        ignoreSavedLocation || Object.keys(defaultFilters).some(key => filters[key] !== defaultFilters[key])) {
        window.history.replaceState(window.history.state, '', url);
    }
}
