import { startDraftSync } from '../services/draftSync.js';
import { listenForIntent } from './hoverPrefetch.js';
import usePageTransition from './usePageTransition.js';
import PageError from '../pages/ErrorPage.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useLayoutEffect } from 'react';
import ConnectionRecovery from './ConnectionRecovery.jsx';
import { createBrowserRouter, matchRoutes, Outlet, redirectDocument, ScrollRestoration, useLoaderData, useLocation, useNavigate, useNavigation } from 'react-router';

const routes = [
    page('/admin', () => import('../pages/AdminPage.jsx')),
    page('/owner', () => import('../pages/OwnerPage.jsx')),
    page('/reserve', () => import('../pages/ReservationPage.jsx')),
    page('/read-prescription', () => import('../pages/ReservationPage.jsx')),
    page('/my-profile', () => import('../pages/ReservationPage.jsx')),
    page('/my-reservations', () => import('../pages/ReservationPage.jsx')),
    page('/medicine-directory', () => import('../pages/ReservationPage.jsx')),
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

async function loadPage({ request }) {
    // Lazy routes run their loader on startup. Consume Laravel's document data only once.
    if (initial) {
        const page = initial;
        initial = null;
        const url = new URL(request.url);
        if (url.pathname + url.search === documentUrl) return page;
    }

    const response = await fetch(request.url, {
        headers: { 'X-Mawjood-Page': '1' },
        signal: request.signal,
        cache: 'no-store',
    });
    if (response.redirected) return redirectDocument(response.url);
    if (!response.ok) throw response;
    const data = await response.json();
    // A changed session or locale requires a fresh document and isolated module state.
    if (data.accountId !== accountId || data.role !== role || data.language !== initialLanguage) {
        return redirectDocument(request.url);
    }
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
            // Fetch route-specific chunks alongside the shell, before the first render.
            if (path === '/medicine-directory') {
                const query = new URLSearchParams(window.location.search);
                if (!['catalog_item', 'medicine_id', 'search'].some(key => query.get(key))) {
                    await Promise.all([screen, import('../customer/MedicineDirectory.jsx')]);
                }
            }
            if (path === '/my-profile') await Promise.all([screen, import('../customer/CustomerProfile.jsx')]);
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
