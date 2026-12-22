import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router';
import Skeleton from '../components/Skeleton.jsx';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Content from '../customer/CustomerSearchPage.jsx';
import '../customer/booking-theme.css';

const Reservation = lazy(() => import('../customer/ReservationPage.jsx'));

export default function CustomerSearchPage(page) {
    const resume = new URLSearchParams(useLocation().search).has('continue_from');
    return <CustomerLayout page={page}>
        <div id="reservation-content">
            {resume ? <Suspense fallback={<Skeleton variant="detail" />}>
                <Reservation mode="customer-prescription-page" />
            </Suspense> : <Content {...page} />}
        </div>
    </CustomerLayout>;
}
