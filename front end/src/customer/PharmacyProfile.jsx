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

export default function PharmacyProfile({ profile, language, medicineUrl, takeInventory }) {
    const searchUrl = '/reserve?lang=' + language;
    const selectedId = new URLSearchParams(window.location.search).get('medicine_id');
    return <>
        <main className="pharmacy-profile">
            <PharmacyProfileHero profile={profile} language={language} />
            <PharmacyProfileInformation profile={profile} language={language} />
            <div className="pharmacy-profile-content">
                <PharmacyProfileInventory takeInventory={takeInventory} profile={profile} language={language} medicineUrl={medicineUrl} searchUrl={searchUrl}
                    selectedId={/^[1-9]\d{0,18}$/.test(selectedId ?? '') ? selectedId : null}
                    mobileMap={<PharmacyProfileLocation profile={profile} language={language} mobile />} />
                <PharmacyProfileLocation profile={profile} language={language} />
            </div>
            <PharmacyProfileReviews {...{ profile, language }} />
        </main>
    </>;
}
