import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router';
import Skeleton from '../components/Skeleton.jsx';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Content from '../customer/CustomerSearchPage.jsx';
import { readReservationSelection } from '../customer/reservationSelection.js';
import '../customer/booking-theme.css';

const Reservation = lazy(() => import('../customer/ReservationPage.jsx'));

export default function CustomerSearchPage(page) {
    const { pathname, search } = useLocation();
    const query = new URLSearchParams(search);
    const directory = pathname === '/medicine-directory';
    const resume = query.has('continue_from') || (directory && readReservationSelection(query));
    return <CustomerLayout page={page}>
        <div id="reservation-content">
            {resume ? <Suspense fallback={<Skeleton variant="detail" />}>
                <Reservation mode={directory ? page.bodyClass : 'customer-prescription-page'} />
            </Suspense> : <Content {...page} />}
        </div>
    </CustomerLayout>;
}
