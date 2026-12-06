import { createRoot } from 'react-dom/client';
import SmartMedicineSearch from './SmartMedicineSearch';

export default function mountLandingSmartSearch(root) {
    const form = document.getElementById('landing-medicine-search');

    function search(term, corrected) {
        const url = new URL(form.action);
        url.searchParams.set('lang', form.elements.lang.value);
        url.searchParams.set('search', term);
        if (corrected) url.searchParams.set('smart_correction', '1');
        window.location.assign(url);
    }

    createRoot(root).render(<SmartMedicineSearch getInput={() => form.elements.search} onSearch={search} />);
}
