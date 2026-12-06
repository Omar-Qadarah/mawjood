import { useState } from 'react';
import { Field, Notice } from '../admin/ui';
import { saveOwnedPharmacyPhoto } from '../services/pharmacies';

export function PharmacyProfilePhotos({ pharmacy, onSaved }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    async function save(kind, label, form = null) {
        setBusy(true);
        setError('');
        setMessage('');
        try {
            const { data } = await saveOwnedPharmacyPhoto(pharmacy.id, kind, form ? new FormData(form) : null);
            onSaved(data);
            form?.reset();
            setMessage(label + (form ? ' saved.' : ' removed.'));
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <section className="fieldset">
        <h3>Public profile photos</h3>
        <p>JPEG, PNG or WebP, up to 5 MB each.</p>
        <Notice error>{error}</Notice>
        <Notice>{message}</Notice>
        {[['cover', 'Cover photo'], ['profile', 'Profile photo']].map(([kind, label]) => {
            const url = pharmacy[kind + '_photo_url'];
            return <form key={kind} className="record-form" onSubmit={event => {
                event.preventDefault();
                save(kind, label, event.currentTarget);
            }}>
                {url && <a className="text-button" href={url} target="_blank" rel="noopener">Preview {label.toLowerCase()}</a>}
                <Field label={label}>
                    <input name="image" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} required />
                </Field>
                <div className="form-actions">
                    {url && <button className="button secondary destructive-action" type="button" disabled={busy}
                        onClick={() => save(kind, label)}>Remove {label.toLowerCase()}</button>}
                    <button className="button secondary" type="submit" disabled={busy}>Upload {label.toLowerCase()}</button>
                </div>
            </form>;
        })}
    </section>;
}
