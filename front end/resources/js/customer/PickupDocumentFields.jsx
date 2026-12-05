import { Field } from '../admin/ui';

export default function PickupDocumentFields({ busy }) {
    const formats = 'image/jpeg,image/png,image/webp';

    return <fieldset className="pickup-documents">
        <legend>Pickup documents</legend>
        <p>Upload the pickup person’s ID and the prescription. Bring both originals to the pharmacy.</p>
        <Field label="Pickup person’s ID">
            <input type="file" name="picker_id" accept={formats} required disabled={busy} />
        </Field>
        <Field label="Prescription">
            <input type="file" name="image" accept={formats} required disabled={busy} />
        </Field>
    </fieldset>;
}
