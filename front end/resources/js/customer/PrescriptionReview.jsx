import { useRef, useState } from 'react';
import { Field, Notice } from '../admin/ui';
import { readPrescription } from '../services/prescriptions';

const maxSearchMedicines = 12;
const maxPackageQuantity = 4294967295;

function isReadyForSearch(medicine) {
    const quantity = Number(medicine.quantity);
    return medicine.name.trim() && Array.from(medicine.name).length <= 100
        && medicine.strength.trim() && Array.from(medicine.strength).length <= 50
        && Number.isInteger(quantity) && quantity >= 1 && quantity <= maxPackageQuantity;
}

export default function PrescriptionReview({ busy, initialMedicines, onSearch, onClearResults, onReadAnotherPhoto }) {
    const [image, setImage] = useState(null);
    const [provider, setProvider] = useState('gemini');
    const [consent, setConsent] = useState(false);
    const [medicines, setMedicines] = useState(() => initialMedicines?.map(item => ({ ...item, selected: true })) ?? null);
    const [reading, setReading] = useState(false);
    const [error, setError] = useState('');
    const addedMedicineIndex = useRef(null);

    const selectedMedicines = medicines?.filter(medicine => medicine.selected) ?? [];
    const tooManySelected = selectedMedicines.length > maxSearchMedicines;
    const canSearch = !busy && selectedMedicines.length > 0 && !tooManySelected && selectedMedicines.every(isReadyForSearch);

    async function read(event) {
        event.preventDefault();
        if (!image || !consent || reading) return;
        setReading(true);
        setError('');
        try {
            const { data } = await readPrescription(image, provider, consent);
            setMedicines(data.map(medicine => ({
                ...medicine, strength: medicine.strength ?? '', quantity: 1,
                selected: Boolean(medicine.name.trim() && medicine.strength?.trim()),
            })));
            setImage(null);
            setConsent(false);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setReading(false);
        }
    }

    function selectProvider(next) {
        setProvider(next);
        setConsent(false);
        setError('');
    }

    function edit(index, field, value) {
        setMedicines(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
        onClearResults();
    }

    function addMedicine() {
        addedMedicineIndex.current = medicines.length;
        setMedicines(current => [...current, { name: '', strength: '', quantity: 1, selected: true }]);
        onClearResults();
    }

    function selectAll(selected) {
        setMedicines(current => current.map(medicine => ({ ...medicine, selected })));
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
                <Field label="Prescription reader">
                    <select value={provider} disabled={reading} onChange={event => selectProvider(event.target.value)}>
                        <option value="gemini">Google Gemini</option>
                        <option value="ollama">Local Ollama</option>
                    </select>
                </Field>
                {provider === 'gemini' && <p className="prescription-provider-note">This option sends your photo to Google. Google may use free-tier submissions to improve its products.</p>}
                <label className="prescription-consent">
                    <input type="checkbox" required checked={consent} disabled={reading} onChange={event => setConsent(event.target.checked)} />
                    <span>{provider === 'gemini'
                        ? 'I consent to sending this photo to Google Gemini to read the medicine names and strengths.'
                        : 'I consent to Mawjood processing this photo locally to read the medicine names and strengths.'}</span>
                </label>
                <button className="button primary" disabled={!image || !consent || reading}>
                    {reading ? 'Reading photo…' : provider === 'gemini' ? 'Send photo to Gemini' : 'Read photo locally'}
                </button>
                {provider === 'gemini' && error && <button className="button secondary" type="button"
                    onClick={() => selectProvider('ollama')}>Try local Ollama</button>}
            </form>
        </> : <>
            <h2>{initialMedicines ? 'Review your medicines' : 'Review the medicines found'}</h2>
            <p>{initialMedicines ? 'Check the saved names, strengths, and quantities. Fill in any missing details for the medicines you want to search for.'
                : 'Select the medicines you want to search for, then check their names, strengths, and quantities. Cards with missing details start unselected.'}</p>
            {medicines.length === 0 && <p>No medicine names were clear enough to read. Add a medicine or try a clearer photo.</p>}
            <form className="prescription-confirm" noValidate onSubmit={event => {
                event.preventDefault();
                if (!canSearch) return;
                onSearch(selectedMedicines.map(medicine => ({
                    name: medicine.name.trim(), strength: medicine.strength.trim(), quantity: Number(medicine.quantity),
                })));
            }}>
                <div className="prescription-search-actions">
                    <button className="button secondary" type="button" disabled={busy} onClick={addMedicine}>Add medicine</button>
                    {medicines.length > 0 && <>
                        <button className="button secondary" type="button" disabled={busy || selectedMedicines.length === medicines.length}
                            onClick={() => selectAll(true)}>Select all</button>
                        <button className="button secondary" type="button" disabled={busy || selectedMedicines.length === 0}
                            onClick={() => selectAll(false)}>Clear selection</button>
                        <span role="status">{selectedMedicines.length} of {medicines.length} selected</span>
                    </>}
                </div>
                {medicines.map((medicine, index) => <fieldset
                    className="prescription-medicine-line" data-selected={medicine.selected} key={index}
                    onClick={event => {
                        if (!busy && !event.target.closest('input, label, button, select, textarea, a')) {
                            edit(index, 'selected', !medicine.selected);
                        }
                    }}>
                    <legend>
                        <button type="button" className="prescription-medicine-choice"
                            aria-pressed={medicine.selected} disabled={busy}
                            onClick={() => edit(index, 'selected', !medicine.selected)}>
                            Medicine {index + 1}
                        </button>
                    </legend>
                    <Field label={'Medicine name ' + (index + 1)}>
                        <input required={medicine.selected} maxLength={100} value={medicine.name} disabled={busy}
                            ref={input => {
                                if (input && addedMedicineIndex.current === index) {
                                    addedMedicineIndex.current = null;
                                    input.focus();
                                }
                            }}
                            onChange={event => edit(index, 'name', event.target.value)} />
                    </Field>
                    <Field label={'Strength ' + (index + 1)}>
                        <input required={medicine.selected} maxLength={50} value={medicine.strength} placeholder="e.g. 500 mg" disabled={busy}
                            onChange={event => edit(index, 'strength', event.target.value)} />
                    </Field>
                    <Field label={'Packages ' + (index + 1)}>
                        <input type="number" required={medicine.selected} min="1" max={maxPackageQuantity} step="1" value={medicine.quantity} disabled={busy}
                            onChange={event => edit(index, 'quantity', event.target.value)} />
                    </Field>
                </fieldset>)}
                {selectedMedicines.length > 0 && !busy && !canSearch && <p role="status">{tooManySelected
                    ? 'Select up to ' + maxSearchMedicines + ' medicines per search.'
                    : 'Fill in the name, strength, and quantity for each selected medicine.'}</p>}
                {medicines.length > 0 && <button className="button primary" disabled={!canSearch}>
                    {busy ? 'Searching…' : 'Confirm selected and search'}
                </button>}
            </form>
            <button className="button secondary" type="button" disabled={busy} onClick={() => {
                setMedicines(null);
                setError('');
                onReadAnotherPhoto();
            }}>Read another photo</button>
        </>}
        <a className="text-button" href="/reserve">Search by medicine name instead</a>
    </section>;
}
