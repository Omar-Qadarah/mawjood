import { Field } from '../admin/ui';

export default function PickupDocumentFields({ busy }) {
    const formats = 'image/jpeg,image/png,image/webp';

    const arabic = document.documentElement.lang === 'ar';

    return <fieldset className="pickup-documents">
        <legend>{arabic ? 'مستندات الاستلام' : 'Pickup documents'}</legend>
        <p>{arabic ? 'أرفق هوية المستلم والوصفة الطبية، وأحضر المستندين الأصليين إلى الصيدلية.'
            : 'Upload the pickup person’s ID and the prescription. Bring both originals to the pharmacy.'}</p>
        <div className="pickup-document-files">
            <Field label={arabic ? 'هوية المستلم' : 'Pickup person’s ID'}>
                <input type="file" name="picker_id" accept={formats} required disabled={busy} />
            </Field>
            <Field label={arabic ? 'الوصفة الطبية' : 'Prescription'}>
                <input type="file" name="image" accept={formats} required disabled={busy} />
            </Field>
        </div>
    </fieldset>;
}
