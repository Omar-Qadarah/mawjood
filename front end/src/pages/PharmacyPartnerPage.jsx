import CustomerLayout from '../layouts/CustomerLayout.jsx';
import Content from '../customer/PharmacyPartnerPage.jsx';
import { laravelSettings } from '../services/laravel.js';

export default function PharmacyPartnerPage(page) {
    return <CustomerLayout page={page}>
        <div id="partner-content">
            <Content {...page} photo={laravelSettings.photo} signup={'/signup?from=owner&lang=' + page.language} />
        </div>
    </CustomerLayout>;
}
