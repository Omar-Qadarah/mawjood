import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import CustomerHomeFooter from '../../../src/components/auth/CustomerHomeFooter.jsx';
import PharmacyProfileHero from './PharmacyProfileHero.jsx';
import PharmacyProfileInformation from './PharmacyProfileInformation.jsx';
import PharmacyProfileInventory from './PharmacyProfileInventory.jsx';
import PharmacyProfileLocation from './PharmacyProfileLocation.jsx';
import PharmacyProfileReviews from './PharmacyProfileReviews.jsx';
import '../admin/admin.css';
import './reservation.css';
import './medicine-results.css';
import './reference-search.css';
import './pharmacy-profile.css';

const root = document.getElementById('mawjood-pharmacy-profile');
const profile = JSON.parse(root.dataset.profile);
const language = document.documentElement.lang;
const searchUrl = root.dataset.searchUrl + '?lang=' + language;
const selectedId = new URLSearchParams(window.location.search).get('medicine_id');
const footer = document.querySelector('[data-pharmacy-profile-footer]');

function PharmacyProfile() {
    return <>
        <main className="pharmacy-profile">
            <PharmacyProfileHero profile={profile} language={language} />
            <PharmacyProfileInformation profile={profile} language={language} />
            <div className="pharmacy-profile-content">
                <PharmacyProfileInventory profile={profile} language={language} medicineUrl={root.dataset.medicineUrl} searchUrl={searchUrl}
                    selectedId={/^[1-9]\d{0,18}$/.test(selectedId ?? '') ? selectedId : null}
                    mobileMap={<PharmacyProfileLocation profile={profile} language={language} mobile />} />
                <PharmacyProfileLocation profile={profile} language={language} />
            </div>
            <PharmacyProfileReviews {...{ profile, language }} />
        </main>
        {footer && createPortal(<CustomerHomeFooter language={language} searchTarget={searchUrl + '#medicine-query'} />, footer)}
    </>;
}

createRoot(root).render(<PharmacyProfile />);
