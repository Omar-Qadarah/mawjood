import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Content from '../customer/PharmacyDirectory.jsx';
import '../customer/booking-theme.css';

export default function PharmacyDirectory(page) {
    return <CustomerLayout page={page}>
        <div id="directory-content">
            <Content {...page} />
        </div>
    </CustomerLayout>;
}
