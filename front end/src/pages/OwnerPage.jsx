import { useLocation, useNavigate } from 'react-router';
import '../styles/portalBadges.css';
import '../css/feedback.css';
import '../styles/ownerPortalStyle.css';
import OwnerWorkspace from '../components/layout/OwnerWorkspace.jsx';

const screens = ['today', 'reservations', 'inventory', 'stock-history', 'dashboard', 'my-pharmacies', 'owner-profile'];

function currentRoute(search) {
    const params = new URLSearchParams(search);
    const view = params.get('view');
    const screen = screens.includes(view) ? view : 'today';
    const id = Number(params.get('medicine'));
    const pharmacy = Number(params.get('pharmacy'));
    const reservation = Number(params.get('reservation'));
    const reservationId = screen === 'reservations' && Number.isSafeInteger(reservation) && reservation > 0 ? reservation : null;
    const pharmacyId = screen === 'my-pharmacies' && Number.isSafeInteger(pharmacy) && pharmacy > 0 ? pharmacy : null;
    return { screen, pharmacyId, reservationId, medicineId: Number.isSafeInteger(id) && id > 0 ? id : null, restoreExpanded: params.get('expanded') === '1' };
}

function destination(screen, { medicineId, expanded, pharmacyId, reservationId } = {}) {
    const url = new URL(window.location.href);
    if (screen === 'today') url.searchParams.delete('view');
    else url.searchParams.set('view', screen);
    if (medicineId && ['inventory', 'stock-history'].includes(screen)) {
        url.searchParams.set('medicine', String(medicineId));
        if (expanded) url.searchParams.set('expanded', '1');
        else url.searchParams.delete('expanded');
    } else {
        url.searchParams.delete('medicine');
        url.searchParams.delete('expanded');
    }
    if (screen === 'my-pharmacies' && pharmacyId) url.searchParams.set('pharmacy', String(pharmacyId));
    else url.searchParams.delete('pharmacy');
    if (screen === 'reservations' && reservationId) url.searchParams.set('reservation', String(reservationId));
    else url.searchParams.delete('reservation');
    return url;
}

export default function OwnerPage({ avatar, initialSection, initialView, takeSites, takeOwnerDetail }) {
    const go = useNavigate();
    const route = currentRoute(useLocation().search);

    async function navigate(next, options) {
        if (!screens.includes(next)) return;
        const url = destination(next, options);
        if (url.href === window.location.href) return;
        if (route.screen === 'inventory' && next === 'stock-history' && options?.medicineId) {
            const inventory = destination('inventory', options);
            await go(inventory.pathname + inventory.search + inventory.hash, { replace: true, preventScrollReset: true });
        }
        go(url.pathname + url.search + url.hash);
        window.scrollTo(0, 0);
    }

    return <OwnerWorkspace live initialAvatar={avatar} initialSection={initialSection} initialView={initialView} takeSites={takeSites} takeOwnerDetail={takeOwnerDetail} {...route} onNavigate={navigate} />;
}
