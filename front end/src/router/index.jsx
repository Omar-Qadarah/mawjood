import { adminViews } from './adminViews.js';
import { dashboardQuery, defaultPeriod, getAdminSummary } from '../services/dashboard.js';
import { startDetail } from '../services/detailStartup.js';
import { DirectoryView } from '../customer/DirectoryView.js';
import { startDraftSync } from '../services/draftSync.js';
import { listenForIntent } from './hoverPrefetch.js';
import usePageTransition from './usePageTransition.js';
import PageError from '../pages/ErrorPage.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useLayoutEffect } from 'react';
import ConnectionRecovery from './ConnectionRecovery.jsx';
import { createBrowserRouter, matchRoutes, Outlet, redirectDocument, ScrollRestoration, useLoaderData, useLocation, useNavigate, useNavigation } from 'react-router';

// Separate loaders keep each route paired with its own CSS in the production build.
const customerViews = {
    '/my-profile': () => import('../customer/CustomerProfile.jsx'),
    '/read-prescription': () => import('../customer/PrescriptionReview.jsx'),
};

const routes = [
    page('/admin', () => import('../pages/AdminPage.jsx')),
    page('/owner', () => import('../pages/OwnerPage.jsx')),
    page('/reserve', () => import('../pages/ReservationPage.jsx')),
    page('/read-prescription', () => import('../pages/ReservationPage.jsx')),
    page('/my-profile', () => import('../pages/ReservationPage.jsx')),
    page('/my-reservations', () => import('../pages/BookingHistoryPage.jsx')),
    page('/medicine-directory', () => import('../pages/CustomerSearchPage.jsx')),
    page('/pharmacies/:pharmacy', () => import('../pages/PharmacyProfile.jsx')),
    page('/for-pharmacies', () => import('../pages/PharmacyPartnerPage.jsx')),
    page('/favorites', () => import('../pages/FavoritesPage.jsx')),
    page('/pharmacy-directory', () => import('../pages/PharmacyDirectory.jsx')),
    page('/search', () => import('../pages/CustomerSearchPage.jsx')),
    page('/', () => import('../pages/HomePage.jsx')),
    page('/admin/login', () => import('../layouts/AuthLayout.jsx')),
    page('/login', () => import('../layouts/AuthLayout.jsx')),
    page('/signup', () => import('../layouts/AuthLayout.jsx')),
    page('/forgot-password', () => import('../layouts/AuthLayout.jsx')),
    page('/reset-password', () => import('../layouts/AuthLayout.jsx')),
    page('/admin/forgot-password', () => import('../layouts/AuthLayout.jsx')),
    page('/admin/reset-password', () => import('../layouts/AuthLayout.jsx')),
    page('/about', () => import('../pages/AboutPage.jsx')),
];

const documentUrl = window.location.pathname + window.location.search;
let initial = window.mawjood.page;
window.mawjood.settings.language = initial.language;
window.mawjood.settings.accountId = initial.accountId;
startDraftSync(initial, window.mawjood.settings.accountDrafts);
delete window.mawjood.settings.accountDrafts;
delete window.mawjood.page;
const { language: initialLanguage, accountId, role } = initial;

function startBookingSession(signal, identity) {
    return startDetail(
        async abort => {
            const user = identity && await identity;
            if (user) return { data: user };
            return import('../services/auth.js').then(api => api.getSession(abort));
        },
        current => current === accountId,
        signal,
    );
}

function prepareCustomerScreen(url, signal, documentPage) {
    if (role !== 'customer') return;
    if (url.pathname === '/my-profile' || (url.pathname === '/read-prescription'
        && !url.searchParams.has('reservation') && !url.searchParams.has('continue_from'))) {
        return startBookingSession(signal);
    }
    if (url.pathname !== '/my-reservations' || url.searchParams.has('checkout')) return;
    if (/^[1-9]\d{0,18}$/.test(url.searchParams.get('reservation') ?? '')) {
        void import('../pages/BookingHistoryPage.jsx').then(page => page.prepareDetails()).catch(() => {});
    } else if (documentPage && !url.searchParams.has('reservation')) {
        // The authenticated list verifies the account for this document only.
        const history = import('../pages/BookingHistoryPage.jsx')
            .then(api => api.startHistory(url.searchParams, signal)).catch(() => undefined);
        documentPage.historyStart = history.then(start => start?.take);
        return startBookingSession(signal, history.then(start => start?.identity));
    }
    return startBookingSession(signal);
}

if (['/my-reservations', '/my-profile', '/read-prescription'].includes(location.pathname)) {
    const url = new URL(location.href);
    const signal = new AbortController().signal;
    initial.takeSession = prepareCustomerScreen(url, signal, initial);
}

// Start the same authenticated read alongside the screen. No session is shared between visits.
if (role === 'customer' && location.pathname === '/reserve' && initial.bodyClass === 'customer-booking-shell'
    && !new URLSearchParams(location.search).has('reservation')) {
    const query = new URLSearchParams(location.search);
    const signal = new AbortController().signal;
    initial.takeSession = startBookingSession(signal);
    if (query.get('draft') === '1') {
        void import('../customer/ReservationDraftDialog.jsx').catch(() => {});
    } else {
        const pharmacy = query.get('pharmacy');
        const listing = query.get('listing');
        if ([pharmacy, listing].every(id => /^[1-9]\d{0,18}$/.test(id ?? ''))) {
            // This read is public. Only the verified customer can restore the cart.
            initial.listingStart = Promise.all([
                import('../customer/reservationDraft.js'), import('../services/reservations.js'),
            ]).then(([draft, api]) => {
                if (draft.readReservationDrafts('.direct.' + listing)[pharmacy]) return;
                return startDetail(
                    abort => api.getPharmacyReservationStock(pharmacy, { listing }, abort),
                    selection => selection.pharmacy === pharmacy && selection.listing === listing,
                    signal,
                );
            }).catch(() => undefined);
        }
    }
}

if (role === 'owner' && location.pathname === '/owner'
    && ['inventory', 'stock-history', 'dashboard', 'reservations', 'today', 'my-pharmacies', 'owner-profile'].includes(new URLSearchParams(location.search).get('view'))) {
    const query = new URLSearchParams(location.search);
    const inventory = query.get('view') === 'inventory';
    const selected = Number(query.get(inventory ? 'medicine' : 'reservation'));
    const read = (path, signal) => import('../services/laravel.js').then(api => api.request('/pharmacy-operations/' + path, { signal }));
    if ((inventory || query.get('view') === 'reservations') && Number.isSafeInteger(selected) && selected > 0) {
        initial.takeOwnerDetail = startDetail(
            signal => read((inventory ? 'inventory-items/' : 'reservations/') + selected, signal),
            current => current.inventory === inventory && current.selected === selected,
            new AbortController().signal,
        );
    }
    initial.takeSites = startDetail(
        signal => read('pharmacies', signal),
        revision => revision === 0,
        new AbortController().signal,
    );
}

// Use only the authenticated initial document. Filtered visits start their own request.
if (role === 'admin' && location.pathname === '/admin') {
    const params = new URLSearchParams(location.search);
    if ((params.get('section') || 'dashboard') === 'dashboard'
        && [...params.keys()].every(key => key === 'section' || key === 'lang')) {
        const query = dashboardQuery('', defaultPeriod);
        initial.takeDashboard = startDetail(
            signal => getAdminSummary(query, signal),
            current => current.from === query.from && current.to === query.to && !current.governorate,
            new AbortController().signal,
        );
    }
}

// Share the same guarded reads between a fresh document and in-app navigation.
function preparePublic(target, signal, direct = false) {
    const { pathname, searchParams } = target;
    const searchStart = pathname === '/search' && searchParams.has('search') && !accountId
        && (direct || (location.pathname === '/' && searchParams.get('lang') === initialLanguage))
        ? import('../customer/startMedicineSearch.js')
            .then(api => api.startMedicineSearch(searchParams, signal)).catch(() => undefined)
        : null;
    const id = searchParams.get('catalog_item');
    const detail = pathname === '/medicine-directory' && /^[1-9]\d{0,18}$/.test(id ?? '')
        ? import('../customer/MedicineProfilePanel.jsx').catch(() => null) : null;
    const takeDetail = detail && (direct || (!accountId && location.pathname === '/medicine-directory'))
        ? startDetail(
            abort => import('../services/laravel.js').then(api => api.request('/medicines/catalog/' + id, { signal: abort })),
            current => current === id, signal,
        ) : undefined;
    const inventory = (direct || location.pathname === '/pharmacy-directory') && /^\/pharmacies\/\d+$/.test(pathname)
        && !searchParams.has('medicine_id') && !searchParams.has('pack_search')
        ? import('../services/inventoryStartup.js').catch(() => null) : null;
    // Attach only to Laravel's validated page, never to a later visit.
    return async page => {
        if (direct && pathname === '/pharmacy-directory' && typeof page.governorate === 'string') {
            page.pharmacyStart = import('../services/pharmacyStartup.js')
                .then(api => api.startPharmacies(page.language, page.governorate, searchParams.get('location') === 'none', signal))
                .catch(() => undefined);
        }
        if (pathname === '/favorites' && page.role === 'customer') {
            void import('../customer/Favorites.jsx').then(api => api.refresh()).catch(() => {});
        }
        if (searchStart) page.searchStart = searchStart;
        if (detail) {
            const panel = await detail;
            if (panel && !signal.aborted) {
                page.DetailPanel = panel.default;
                page.takeDetail = takeDetail;
            }
        }
        if (inventory && page.medicineUrl) {
            const api = await inventory;
            if (api && !signal.aborted) page.takeInventory = api.startInventory(page.medicineUrl, page.language, signal);
        }
    };
}

const documentReady = preparePublic(new URL(location.href), new AbortController().signal, true)(initial);

async function loadPage({ request }) {
    // Lazy routes run their loader on startup. Consume Laravel's document data only once.
    if (initial) {
        const page = initial;
        initial = null;
        const url = new URL(request.url);
        if (url.pathname + url.search === documentUrl) return page;
    }

    const pageResponse = fetch(request.url, {
        headers: { 'X-Mawjood-Page': '1' },
        signal: request.signal,
        cache: 'no-store',
    });
    const target = new URL(request.url);
    const takeSession = prepareCustomerScreen(target, request.signal);
    const attachPublic = preparePublic(target, request.signal);
    const response = await pageResponse;
    if (response.redirected) return redirectDocument(response.url);
    if (!response.ok) throw response;
    const data = await response.json();
    // A changed session or locale requires a fresh document and isolated module state.
    if (data.accountId !== accountId || data.role !== role || data.language !== initialLanguage) {
        return redirectDocument(request.url);
    }
    if (takeSession) return { ...data, takeSession };
    await attachPublic(data);
    return data;
}

function page(path, load) {
    return {
        path, id: path, loader: loadPage, ErrorBoundary: PageError, HydrateFallback: Loading,
        shouldRevalidate: ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
            currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search && ['/owner', '/admin'].includes(path)
                ? false : defaultShouldRevalidate,
        lazy: async () => {
            const screen = load();
            if (location.pathname + location.search === documentUrl) await documentReady;
            // Fetch route-specific chunks alongside the shell, before the first render.
            if (path === '/medicine-directory') {
                const query = new URLSearchParams(window.location.search);
                if (!['catalog_item', 'medicine_id', 'search'].some(key => query.get(key))) {
                    if (window.location.pathname === path && !query.has('continue_from')) {
                        void import('../state/catalogStartup.js').then(({ startCatalog }) => startCatalog(initialLanguage)).catch(() => {});
                    }
                    const [{ default: Screen }, { default: Directory }] = await Promise.all([
                        screen, import('../customer/MedicineDirectory.jsx'),
                    ]);
                    return { Component: () => <DirectoryView.Provider value={Directory}>
                        <Page Screen={Screen} />
                    </DirectoryView.Provider> };
                }
            }
            if (Object.hasOwn(customerViews, path)) {
                const view = customerViews[path]();
                const [{ default: Shell }, { default: CustomerView }] = await Promise.all([screen, view]);
                const Screen = props => <Shell {...props} CustomerView={CustomerView} />;
                return { Component: () => <Page Screen={Screen} /> };
            }
            if (path === '/owner' && location.pathname === path && role === 'owner') {
                const params = new URLSearchParams(location.search);
                const section = params.get('view');
                const view = section === 'reservations' && params.has('reservation') ? import('../features/reservations/ReservationDetails.jsx')
                    : section === 'stock-history' ? import('../features/stock-movements/StockMovements.jsx')
                    : section === 'inventory' && params.has('medicine') ? import('../features/inventory/InventoryDetails.jsx')
                    : section === 'dashboard' ? import('../features/dashboard/OwnerDashboard.jsx')
                    : section === 'my-pharmacies' ? import('../features/pharmacies/OwnerPharmacies.jsx')
                    : section === 'owner-profile' ? import('../features/profile/OwnerProfile.jsx') : null;
                if (view) {
                    const [{ default: Owner }, { default: initialView }] = await Promise.all([screen, view]);
                    const Screen = props => <Owner {...props} initialSection={section} initialView={initialView} />;
                    return { Component: () => <Page Screen={Screen} /> };
                }
            }
            // Load only the initial admin view in parallel with its shell.
            if (path === '/admin' && window.location.pathname === path && role === 'admin') {
                const params = new URLSearchParams(location.search);
                const section = params.get('section') || 'dashboard';
                const view = Object.hasOwn(adminViews, section) ? adminViews[section]() : null;
                if (view) {
                    const unfiltered = !['dashboard', 'profile', 'requests'].includes(section)
                        && [...params.keys()].every(key => key === 'section' || key === 'lang');
                    const table = unfiltered ? import('../api/useAdminResource.js').then(api => ({ current: api.startAdminTable(section) })) : null;
                    const [{ default: Admin }, { default: InitialView }, firstTable] = await Promise.all([screen, view, table]);
                    const Screen = props => <Admin {...props} firstTable={firstTable} initialView={InitialView} initialSection={section} />;
                    return { Component: () => <Page Screen={Screen} /> };
                }
            }
            const { default: Screen } = await screen;
            return { Component: () => <Page Screen={Screen} /> };
        },
    };
}

function Page({ Screen }) {
    const data = useLoaderData();
    const location = useLocation();
    const portal = data.bodyClass === 'portal';

    useLayoutEffect(() => {
        document.title = data.title;
        document.body.className = data.bodyClass;
        document.body.style.margin = portal ? '0' : '';
        document.documentElement.lang = data.language;
        document.documentElement.dir = data.language === 'ar' ? 'rtl' : 'ltr';
        document.querySelector('meta[name="csrf-token"]').content = data.csrf;
    }, [data, portal]);

    const key = portal ? location.pathname : location.pathname + location.search;
    return <Screen key={data.mode === 'reset' ? location.key + location.hash : key} {...data} />;
}

function routeForLink(link) {
    if (!link || link.target || link.hasAttribute('download') || link.origin !== window.location.origin) return;
    if (link.pathname.startsWith('/pharmacies/') && !/^\/pharmacies\/\d+$/.test(link.pathname)) return;
    const requested = new URLSearchParams(link.search).get('lang');
    if (requested && requested !== initialLanguage) return;
    return matchRoutes(routes, link.pathname)?.[0].route.id;
}

function Navigation() {
    usePageTransition();
    useLayoutEffect(() => listenForIntent(routeForLink), []);
    const navigation = useNavigation();
    const navigate = useNavigate();
    useLayoutEffect(() => {
        function follow(event) {
            if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const link = event.target.closest('a[href]');
            if (!routeForLink(link)) return;
            event.preventDefault();
            const from = window.location.pathname + window.location.search;
            navigate(link.pathname + link.search + link.hash, { state: link.pathname === '/reserve' ? { from } : null });
        }
        function restore(event) {
            if (event.persisted) window.location.reload();
        }
        function refreshGuest(event) {
            if (!accountId && event.key === 'mawjood.session.signed-in') window.location.reload();
        }
        window.addEventListener('storage', refreshGuest);
        document.addEventListener('click', follow);
        window.addEventListener('pageshow', restore);
        return () => {
            window.removeEventListener('storage', refreshGuest);
            document.removeEventListener('click', follow);
            window.removeEventListener('pageshow', restore);
        };
    }, [navigate]);

    return <>
        {navigation.state === 'loading' && <div className="mw-route-progress" role="status">
            <span className="mw-loading-label">{document.documentElement.lang === 'ar' ? 'جارٍ التحميل…' : 'Loading…'}</span>
        </div>}
        {accountId && <ConnectionRecovery accountId={accountId} role={role} />}
        <Outlet />
        <ScrollRestoration />
    </>;
}

function Loading() {
    return <Skeleton variant="page" />;
}

const current = matchRoutes(routes, window.location)?.[0];
const router = createBrowserRouter([{ Component: Navigation, ErrorBoundary: PageError, children: routes, HydrateFallback: Loading }], {
    hydrationData: current ? { loaderData: { [current.route.id]: initial } } : undefined,
});

export default router;
