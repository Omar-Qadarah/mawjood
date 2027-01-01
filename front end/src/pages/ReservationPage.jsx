import { Navigate, useLocation } from 'react-router';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Reservation from '../customer/ReservationPage.jsx';
import '../customer/booking-theme.css';

export default function ReservationPage(page) {
    const { pathname, search, hash } = useLocation();
    const query = new URLSearchParams(search);
    if (pathname === '/read-prescription' && query.has('continue_from') && !query.has('reservation')) {
        return <Navigate replace to={'/search' + search + hash} />;
    }
    const footer = page.bodyClass !== 'customer-search-shell';
    return <CustomerLayout page={page} footer={footer}>
        <div id="reservation-content"><Reservation CustomerView={page.CustomerView} takeSession={page.takeSession} mode={page.bodyClass} csrf={page.csrf} logout={page.logout} /></div>
    </CustomerLayout>;
}
