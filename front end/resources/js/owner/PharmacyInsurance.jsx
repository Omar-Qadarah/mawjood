import { useEffect, useState } from 'react';
import { Notice } from '../admin/ui';
import { getPharmacyInsurance, listPublicInsurers, savePharmacyInsurance } from '../services/insurance';

export function PharmacyInsurance({ pharmacyId }) {
    const [options, setOptions] = useState(null);
    const [selected, setSelected] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        const request = new AbortController();
        Promise.all([listPublicInsurers(request.signal), getPharmacyInsurance(pharmacyId, request.signal)])
            .then(([insurers, pharmacy]) => {
                setOptions(insurers.data);
                setSelected(pharmacy.data);
            }).catch(exception => { if (!request.signal.aborted) setError(exception.message); });
        return () => request.abort();
    }, [pharmacyId]);

    async function save(event) {
        event.preventDefault();
        setBusy(true);
        setSaved(false);
        setError('');
        try {
            const { data } = await savePharmacyInsurance(pharmacyId, selected);
            setSelected(data);
            setSaved(true);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <form onSubmit={save} className="record-form">
        <fieldset className="fieldset">
            <legend>Accepted insurance companies</legend>
            <Notice error>{error}</Notice>
            <Notice>{saved ? 'Accepted insurance saved.' : null}</Notice>
            {options === null && !error && <p role="status">Loading insurers…</p>}
            {options?.length === 0 && <p>No insurance companies are available to select.</p>}
            {options?.map(insurer => <label className="checkbox" key={insurer.id}>
                <input type="checkbox" checked={selected.includes(insurer.id)} disabled={busy} onChange={event => {
                    setSaved(false);
                    setSelected(event.target.checked ? [...selected, insurer.id] : selected.filter(id => id !== insurer.id));
                }} />{insurer.name}
            </label>)}
            {options?.length > 0 && <button className="button secondary" disabled={busy}>Save accepted insurance</button>}
        </fieldset>
    </form>;
}
