import { useEffect, useState } from 'react';
import { getOwnedPharmacy, updateOwnedPharmacy } from '../services/pharmacies';
import { PharmacyDetails } from '../admin/PharmacyDetails';
import { PharmacyForm } from '../admin/PharmacyForm';
import { Modal, Notice } from '../admin/ui';
import { PharmacyInsurance } from './PharmacyInsurance';
import { PharmacyProfilePhotos } from './PharmacyProfilePhotos';

export function OwnerPharmacyRecord({ pharmacyId, editing, onClose, onSaved }) {
    const [pharmacy, setPharmacy] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        const request = new AbortController();
        getOwnedPharmacy(pharmacyId, request.signal)
            .then(({ data }) => { if (!request.signal.aborted) setPharmacy(data); })
            .catch((error) => { if (!request.signal.aborted) setError(error.message); });
        return () => request.abort();
    }, [pharmacyId]);

    async function save(details) {
        const { data } = await updateOwnedPharmacy(pharmacyId, details);
        onSaved(data);
    }

    if (pharmacy && editing) return <PharmacyForm ownerEditing pharmacy={pharmacy} onSave={save} onClose={onClose} />;

    return <Modal title={editing ? 'Edit pharmacy' : pharmacy?.name_en ?? 'Pharmacy details'} onClose={onClose}>
        {pharmacy ? <>
            {pharmacy.status === 'pending' && <Notice>This application is waiting for admin approval.</Notice>}
            <PharmacyDetails record={pharmacy} statusLabel="Approval status" />
            <PharmacyProfilePhotos key={'photos-' + pharmacyId} pharmacy={pharmacy} onSaved={setPharmacy} />
            <PharmacyInsurance key={pharmacyId} pharmacyId={pharmacyId} />
            <footer className="form-actions"><button className="button secondary" type="button" onClick={onClose}>Done</button></footer>
        </> : error ? <Notice error>{error}</Notice> : <Notice>Loading pharmacy details…</Notice>}
    </Modal>;
}
