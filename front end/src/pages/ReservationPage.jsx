import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Reservation from '../customer/ReservationPage.jsx';
import '../customer/booking-theme.css';

export default function ReservationPage(page) {
    const footer = !['customer-search-shell', 'customer-reservation-history-shell'].includes(page.bodyClass);
    return <CustomerLayout page={page} footer={footer}>
        <div id="reservation-content"><Reservation mode={page.bodyClass} /></div>
    </CustomerLayout>;
}
