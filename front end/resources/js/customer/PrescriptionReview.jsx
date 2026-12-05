import { useState } from 'react';
import { Field, Notice } from '../admin/ui';
import { readPrescription } from '../services/prescriptions';

export default function PrescriptionReview({ busy, onSearch, onClearResults }) {
    const [image, setImage] = useState(null);
    const [consent, setConsent] = useState(false);
    const [medicines, setMedicines] = useState(null);
    const [reading, setReading] = useState(false);
    const [error, setError] = useState('');

    async function read(event) {
        event.preventDefault();
        if (!image || !consent || reading) return;
        setReading(true);
        setError('');
        try {
            const { data } = await readPrescription(image, consent);
            setMedicines(data.map(medicine => ({ ...medicine, strength: medicine.strength ?? '' })));
            setImage(null);
            setConsent(false);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setReading(false);
        }
    }

    function edit(index, field, value) {
        setMedicines(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
        onClearResults();
    }

    return <section className="panel reservation-panel prescription-review">
        <Notice error>{error}</Notice>
        {medicines === null ? <>
            <h2>Upload a prescription photo</h2>
            <p>Crop out your name, ID, and other personal details when possible. Keep the medicine names and strengths visible.</p>
            <form onSubmit={read}>
                <Field label="Prescription photo">
                    <input type="file" accept="image/jpeg,image/png,image/webp" required disabled={reading}
                        onChange={event => { setImage(event.target.files[0] ?? null); setConsent(false); }} />
                </Field>
                <label className="prescription-consent">
                    <input type="checkbox" required checked={consent} disabled={reading} onChange={event => setConsent(event.target.checked)} />
                    <span>I consent to Mawjood processing this photo locally to read the medicine names and strengths.</span>
                </label>
                <button className="button primary" disabled={!image || !consent || reading}>
                    {reading ? 'Reading photo…' : 'Send photo and read prescription'}
                </button>
            </form>
        </> : <>
            <h2>Review the medicines found</h2>
            <p>Compare each name and strength with the original. Correct any mistakes before searching for stock.</p>
            {medicines.length === 0 && <p>No medicine names were clear enough to read. Try a clearer photo or search by name.</p>}
            {medicines.map((medicine, index) => <form key={index} onSubmit={event => {
                event.preventDefault();
                onSearch({ search: medicine.name.trim(), strength: medicine.strength.trim() });
            }}>
                <Field label={'Medicine name ' + (index + 1)}>
                    <input required maxLength={100} value={medicine.name} disabled={busy}
                        onChange={event => edit(index, 'name', event.target.value)} />
                </Field>
                <Field label={'Strength ' + (index + 1)}>
                    <input required maxLength={50} value={medicine.strength} placeholder="e.g. 500 mg" disabled={busy}
                        onChange={event => edit(index, 'strength', event.target.value)} />
                </Field>
                <button className="button primary" disabled={busy || !medicine.name.trim() || !medicine.strength.trim()}>Confirm and search</button>
            </form>)}
            <button className="button secondary" type="button" disabled={busy} onClick={() => {
                setMedicines(null);
                setError('');
                onClearResults();
            }}>Read another photo</button>
        </>}
        <a className="text-button" href="/reserve">Search by medicine name instead</a>
    </section>;
}
