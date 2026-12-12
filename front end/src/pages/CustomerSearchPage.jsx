import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Content from '../customer/CustomerSearchPage.jsx';
import '../customer/booking-theme.css';

export default function CustomerSearchPage(page) {
    return <CustomerLayout page={page}>
        <div id="reservation-content">
            <Content {...page} />
        </div>
    </CustomerLayout>;
}
