import { useEffect } from 'react';
import { AuthProvider, useAuth } from '../context/AuthContext';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { arabic } from '../customer/reservationLocale';
import '../admin/admin.css';
import '../customer/reservation.css';
import '../customer/booking-theme.css';
import MyReservations from '../customer/MyReservations.jsx';
export { startHistory } from '../customer/MyReservations.jsx';

let preparedDetails;

// The checkout review can warm details without loading them for ordinary list visits.
export async function prepareDetails() {
    preparedDetails ??= (await import('../customer/CustomerReservationDetails.jsx')).default;
}

function History() {
    const { user } = useAuth();
    useEffect(() => {
        if (user === undefined || user?.portal === 'customer') return;
        if (!document.querySelector('form[data-signing-out]')) window.location.replace('/login');
    }, [user]);

    return <div className="customer-reservations-root">
        {user === undefined ? <Skeleton variant="detail" label={arabic ? 'جارٍ تحميل الحجوزات…' : 'Loading reservations…'} />
            : user?.portal === 'customer' && <MyReservations Details={preparedDetails} />}
    </div>;
}

export default function BookingHistoryPage(page) {
    return <CustomerLayout page={page}>
        <div id="reservation-content">
            <AuthProvider takeSession={page.takeSession}><History /></AuthProvider>
        </div>
    </CustomerLayout>;
}
