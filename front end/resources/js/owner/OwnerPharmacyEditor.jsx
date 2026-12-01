import { useEffect, useState } from 'react';
import { api } from '../admin/api';
import { PharmacyForm } from '../admin/PharmacyForm';
import { Modal, Notice } from '../admin/ui';

export function OwnerPharmacyEditor({ pharmacyId, onClose, onSaved }) {
    const [pharmacy, setPharmacy] = useState(null);
    const [error, setError] = useState('');
    const path = '/pharmacy-operations/pharmacies/' + pharmacyId;

    useEffect(() => {
        const request = new AbortController();
        api(path, { signal: request.signal })
            .then(({ data }) => { if (!request.signal.aborted) setPharmacy(data); })
            .catch((error) => { if (!request.signal.aborted) setError(error.message); });
        return () => request.abort();
    }, [path]);

    async function save(details) {
        const { data } = await api(path, { method: 'PATCH', body: details });
        onSaved(data);
    }

    if (pharmacy) return <PharmacyForm ownerEditing pharmacy={pharmacy} onSave={save} onClose={onClose} />;

    return <Modal title="Edit pharmacy" onClose={onClose}>
        {error ? <Notice error>{error}</Notice> : <Notice>Loading pharmacy details…</Notice>}
    </Modal>;
}
