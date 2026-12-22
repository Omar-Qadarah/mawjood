import Toast from '../../components/Toast.jsx';
import { useEffect, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';

const types = ['image/jpeg', 'image/png', 'image/webp'];
const limit = 4 * 1024 * 1024;

export default function MedicinePackagePhoto({ language, current, photo, onChange, processing, setProcessing, invalid }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [preview, setPreview] = useState('');
    const [error, setError] = useState('');
    const input = useRef(null);
    const generation = useRef(0);
    useEffect(() => () => { generation.current++; }, []);
    useEffect(() => {
        if (!photo.file) { setPreview(''); return; }
        const url = URL.createObjectURL(photo.file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [photo.file]);

    async function choose(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setError('');
        if (!types.includes(file.type) || file.size > limit) {
            setError(t('اختر صورة JPEG أو PNG أو WebP بحجم لا يتجاوز ٤ ميغابايت.', 'Choose a JPEG, PNG or WebP image up to 4 MB.'));
            return;
        }
        const ticket = ++generation.current;
        const source = URL.createObjectURL(file);
        setProcessing(true);
        try {
            const image = new Image();
            image.src = source;
            await image.decode();
            if (Math.max(image.naturalWidth, image.naturalHeight) > 6000) throw Error('dimensions');
            const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
            const resized = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .88));
            if (!resized || resized.size > limit) throw Error('encoding');
            if (ticket === generation.current) onChange({
                file: new File([resized], resized.type === 'image/webp' ? 'package.webp' : 'package.png', { type: resized.type }),
                removed: false,
            });
        } catch {
            if (ticket === generation.current) setError(t('تعذّر تجهيز الصورة. استخدم صورة صالحة لا تتجاوز أبعادها ٦٠٠٠ بكسل.', 'Could not prepare the image. Use a valid image up to 6000 pixels on each side.'));
        } finally {
            URL.revokeObjectURL(source);
            if (ticket === generation.current) setProcessing(false);
        }
    }

    const image = photo.file ? preview : !photo.removed && current;
    return <fieldset>
        <legend>{t('صورة العبوة', 'Package photo')}</legend>
        {image ? <div className="admin-medicine-photo"><img src={image} alt={t('صورة عبوة الدواء', 'Medicine package image')} /></div>
            : <div className="admin-medicine-no-photo"><AdminIcon name="image" />{t('لا توجد صورة للعبوة.', 'No package image.')}</div>}
        <div className="admin-medicine-photo-actions">
            <button type="button" className="admin-outline" disabled={processing} onClick={() => input.current.click()}>
                <AdminIcon name="upload" />{image ? t('استبدال الصورة', 'Replace photo') : t('اختيار صورة', 'Choose photo')}
            </button>
            <input type="file" name="package_photo" accept={types.join(',')} hidden ref={input} onChange={choose} />
            {(image || photo.file) && <button type="button" className="admin-outline" disabled={processing}
                onClick={() => { setError(''); onChange({ file: null, removed: Boolean(current) }); }}>
                <AdminIcon name="trash" />{t('إزالة الصورة', 'Remove photo')}
            </button>}
            {photo.removed && current && <button type="button" className="admin-outline" disabled={processing}
                onClick={() => onChange({ file: null, removed: false })}>{t('استعادة الصورة', 'Restore photo')}</button>}
        </div>
        {processing && <p role="status">{t('جارٍ تجهيز الصورة…', 'Preparing photo…')}</p>}
        {(error || invalid) && <Toast error onDismiss={() => setError('')}>{error ||
            t('تعذّر حفظ الصورة. تحقق من نوعها وحجمها ثم حاول مجددًا.', 'Could not save the photo. Check its type and size and try again.')}</Toast>}
    </fieldset>;
}

