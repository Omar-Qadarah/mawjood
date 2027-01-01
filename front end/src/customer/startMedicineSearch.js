import { request } from '../services/laravel';
import medicineQuery, { preference } from './medicineQuery';
import { lastPin } from './searchPin';

// Only a submitted, unfiltered home search. Never speculate on typed text or location.
export function startMedicineSearch(params, signal) {
    const search = params.get('search')?.trim();
    if (!search || search.length > 150 || signal.aborted || lastPin()
        || [...params.keys()].some(key => key !== 'lang' && key !== 'search')) return;

    const desktop = matchMedia('(min-width: 731px)').matches;
    const { baseQuery } = medicineQuery({ search, dedicatedSearch: true,
        filters: { radius: 20, inStock: true, open: false, sort: 'recommended' } });
    baseQuery.set('page', '1');
    baseQuery.set('per_page', preference.read() ?? (desktop ? 12 : 6));
    if (desktop) baseQuery.set('include_map', '1');
    baseQuery.set('matches', 'include');

    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener('abort', cancel, { once: true });
    const response = request('/medicines/search', { query: baseQuery, signal: controller.signal })
        .finally(() => signal.removeEventListener('abort', cancel));
    // A failed navigation may never mount the results screen.
    response.catch(() => {});

    return (query, viewSignal) => {
        if (viewSignal.aborted || query.toString() !== baseQuery.toString() || controller.signal.aborted) {
            cancel();
            return;
        }
        viewSignal.addEventListener('abort', cancel, { once: true });
        return response.finally(() => viewSignal.removeEventListener('abort', cancel));
    };
}
