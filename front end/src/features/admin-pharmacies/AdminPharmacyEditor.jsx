import { useEffect, useState } from 'react';
import PharmacyEditor from '../pharmacies/PharmacyEditor.jsx';
import { insuranceCompanies, encodePharmacyPayload } from '../pharmacies/pharmacyApi.js';
import { request } from '../../../resources/js/services/laravel.js';
import '../pharmacies/pharmacies.css';

export default function AdminPharmacyEditor({ language, theme, site, onSaved, onClose }) {
    const [companies, setCompanies] = useState(null);
    const [directoryFailed, setDirectoryFailed] = useState(false);
    const [revision, retry] = useState(0);
    const source = site ? { ...site, insurer_ids: (site.insurance_companies || []).map(company => company.id) } : null;

    useEffect(() => {
        const controller = new AbortController();
        insuranceCompanies(controller.signal).then(data => {
            if (!controller.signal.aborted) setCompanies(data);
        }).catch(() => {
            if (!controller.signal.aborted) setDirectoryFailed(true);
        });
        return () => controller.abort();
    }, [revision]);

    async function save(fields, files) {
        const body = encodePharmacyPayload(fields, files, site ? 'PATCH' : null);
        const path = '/admin/pharmacies' + (site ? '/' + site.id : '');
        const result = await request(path, { method: site && !(body instanceof FormData) ? 'PATCH' : 'POST', body });
        onSaved(result.data.id, Boolean(site));
    }

    return <div className="admin-pharmacy-editor-host">
        <PharmacyEditor admin language={language} theme={theme} site={source} onClose={onClose} onSave={save}
            companies={companies || []} companiesLoading={companies === null && !directoryFailed} companiesError={directoryFailed}
            onRetryCompanies={() => { setDirectoryFailed(false); retry(previous => previous + 1); }} />
    </div>;
}
