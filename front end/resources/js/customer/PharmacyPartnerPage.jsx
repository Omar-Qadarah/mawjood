import { createRoot } from 'react-dom/client';
import CustomerHomeFooter from '../../../src/components/auth/CustomerHomeFooter.jsx';
import PharmacyPartnerHero from './PharmacyPartnerHero.jsx';
import PharmacyPartnerBenefits from './PharmacyPartnerBenefits.jsx';
import PharmacyPartnerSteps from './PharmacyPartnerSteps.jsx';
import copy from './pharmacyPartnerCopy.js';
import './booking-theme.css';
import './pharmacy-partner.css';

export default function PharmacyPartnerPage({ language, photo, signup }) {
    const text = copy[language];

    return <>
        <main className="partner-page" aria-labelledby="partner-title">
            <PharmacyPartnerHero {...{ text, photo, signup }} />
            <PharmacyPartnerBenefits {...{ text, signup }} />
            <PharmacyPartnerSteps text={text} />
        </main>
        <CustomerHomeFooter language={language} searchTarget={'/search?lang=' + language + '#medicine-query'} />
    </>;
}

const mount = document.getElementById('mawjood-pharmacy-partner');
if (mount) createRoot(mount).render(<PharmacyPartnerPage {...mount.dataset} />);
