import Toast from '../../components/Toast.jsx';
import { useEffect, useRef, useState } from 'react';
import PharmacyIcon from './PharmacyIcon.jsx';

export default function PharmacyPhotoField({ language, kind, current, onChange }) {
    const t = (ar,en) => language === 'ar' ? ar : en;
    const label = kind === 'profile' ? t('الصورة الشخصية','Profile photo') : t('صورة الخلفية','Cover photo');
    const [replacement, setReplacement] = useState(null);
    const [removed, setRemoved] = useState(false);
    const [crop, setCrop] = useState({ zoom: 1, x: 50, y: 50 });
    const [error, setError] = useState('');
    const canvas = useRef(null);
    const generation = useRef(0);
    const url = replacement?.url;

    useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

    useEffect(() => {
        if (kind !== 'profile' || !replacement) return;
        const id = ++generation.current;
        const image = replacement.image;
        const side = Math.min(image.naturalWidth, image.naturalHeight) / crop.zoom;
        const x = (image.naturalWidth - side) * crop.x / 100;
        const y = (image.naturalHeight - side) * crop.y / 100;
        const node = canvas.current;
        node.getContext('2d').drawImage(image, x, y, side, side, 0, 0, 480, 480);
        node.toBlob(blob => {
            if (blob && generation.current === id) onChange(new File([blob], 'profile.webp', { type: blob.type }), false);
        }, 'image/webp', .9);
        return () => { generation.current++; };
    }, [kind, replacement, crop]);

    async function choose(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setError('');
        if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
            setError(t('اختر صورة JPG أو PNG أو WebP بحجم أقل من ٥ ميغابايت.', 'Choose a JPG, PNG or WebP image up to 5 MB.'));
            return;
        }
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.src = url;
        try {
            await image.decode();
            if (image.naturalWidth > 6000 || image.naturalHeight > 6000) throw Error('image dimensions');
            setReplacement({ url, image });
            setRemoved(false);
            setCrop({ zoom: 1, x: 50, y: 50 });
            onChange(file, false);
        } catch {
            URL.revokeObjectURL(url);
            setError(t('تعذّر فتح الصورة أو أبعادها أكبر من ٦٠٠٠ بكسل.', 'The image could not be opened or is larger than 6000 pixels.'));
        }
    }

    const image = url || (!removed && current);
    return <div className="managed-file-card">
        <strong>{label}</strong>
        <div className="managed-photo-stage">
            {image && <button type="button" className="today-outline managed-remove" aria-label={t('إزالة الصورة','Remove photo') + ' · ' + label} onClick={() => { setReplacement(null); setRemoved(true); onChange(null, Boolean(current)); }}>
                <PharmacyIcon name="trash" /></button>}
            {kind === 'profile' && url ? <canvas width="480" height="480" ref={canvas} aria-label={label} role="img" />
                : image ? <img className={`managed-photo-${kind}`} src={image} alt={label} />
                    : <span className="managed-photo-placeholder">{kind === 'profile' && <PharmacyIcon name="store" />}{t('لم يتم اختيار صورة','No photo selected')}</span>}
        </div>
        <div className="managed-photo-tools">
            <label className="file-action managed-upload"><PharmacyIcon name="upload" />{t('اختيار صورة','Choose photo')}
                <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={label} onChange={choose} /></label>
        </div>
        {kind === 'profile' && url && <div className="managed-photo-adjust">
            {[['zoom',t('تكبير','Zoom'),1,3,.01], ['x',t('أفقي','Horizontal'),0,100,1], ['y',t('عمودي','Vertical'),0,100,1]].map(([key,text,min,max,step]) =>
                <label key={key}>{text}<input type="range" min={min} max={max} step={step} value={crop[key]} onChange={event => setCrop(value => ({ ...value, [key]: Number(event.target.value) }))} /></label>)}
        </div>}
        {error && <Toast error onDismiss={() => setError('')}>{error}</Toast>}
    </div>;
}
