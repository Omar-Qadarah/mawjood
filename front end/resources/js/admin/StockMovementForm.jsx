import { useRef, useState } from 'react';
import { adjustStock, receiveStock } from '../services/inventory';
import { Field, Notice } from './ui';

export function StockMovementForm({ item, batch, ownerView, onCancel, onSaved, onBusyChange }) {
    const requestKey = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const adjustment = Boolean(batch);
    const [type, setType] = useState('adjustment');
    const writeOff = adjustment && type === 'write_off';

    async function save(event) {
        event.preventDefault();
        setBusy(true);
        onBusyChange(true);
        setError('');
        const body = Object.fromEntries(new FormData(event.currentTarget));
        try {
            requestKey.current ??= crypto.randomUUID();
            body.request_key = requestKey.current;
            if (writeOff) {
                body.type = 'write_off';
                body.quantity = -Number(body.quantity);
            }
            if (adjustment) await adjustStock(ownerView, item.id, batch.id, body);
            else await receiveStock(ownerView, item.id, body);
            onSaved(writeOff ? 'Stock write-off recorded.' : adjustment ? 'Stock adjustment recorded.' : 'Stock receipt recorded.');
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
            onBusyChange(false);
        }
    }

    return <form className="catalog-fieldset" aria-label={adjustment ? 'Adjust stock' : 'Receive stock'} onSubmit={save}>
        <h3>{adjustment ? 'Adjust ' + batch.batch_no : 'Receive stock'}</h3>
        <Notice error>{error}</Notice>
        <div className="form-grid">
            {!adjustment && <>
                <Field label="Batch number"><input name="batch_no" maxLength={60} required /></Field>
                <Field label="Expiry date"><input name="expiry_date" type="date" required /></Field>
                <Field label={'Purchase cost per package (' + item.medicine.currency + ')'}>
                    <input name="purchase_unit_cost" type="number" inputMode="decimal" min="0" max="9999999.999" step="0.001" required />
                </Field>
            </>}
            {adjustment && <Field label="Movement type"><select value={type} onChange={(event) => setType(event.target.value)} disabled={busy}>
                <option value="adjustment">Count correction</option><option value="write_off">Write off stock</option>
            </select></Field>}
            <Field label={writeOff ? 'Packages to write off' : adjustment ? 'Quantity change' : 'Packages received'}>
                <input name="quantity" type="number" step="1" min={adjustment && !writeOff ? '-2147483648' : '1'} max="2147483647" required
                    placeholder={adjustment && !writeOff ? 'Use a negative number to reduce stock' : undefined} />
            </Field>
            <Field label={adjustment ? 'Reason' : 'Reason (optional)'}><input name="reason" maxLength={255} required={adjustment} /></Field>
        </div>
        <footer className="form-actions">
            <button className="button secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
            <button className="button primary" disabled={busy}>{busy ? 'Saving…' : writeOff ? 'Record write-off' : adjustment ? 'Save adjustment' : 'Record receipt'}</button>
        </footer>
    </form>;
}
