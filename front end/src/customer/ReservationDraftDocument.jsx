import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { language } from './reservationLocale';

const Viewer = lazy(() => import('../features/reservations/ReservationDocumentViewer.jsx'));
const formats = ['image/jpeg', 'image/png', 'image/webp'];
const ar = language === 'ar';
const t = (arText, enText) => ar ? arText : enText;

export default function ReservationDraftDocument({ kind, label, file, onChange, busy }) {
    const [preview, setPreview] = useState(null);
    const [viewing, setViewing] = useState(false);
    const [error, setError] = useState('');
    const input = useRef(null);
    const request = useRef(0);

    useEffect(() => {
        if (!file) { setPreview(null); return; }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    useEffect(() => () => { request.current++; }, []);

    async function select(event) {
        const next = event.target.files?.[0];
        event.target.value = '';
        if (!next) return;
        const version = ++request.current;
        onChange(null);
        setError('');
        if (!formats.includes(next.type) || next.size > 5 * 1024 * 1024) {
            setError(t('اختر صورة JPEG أو PNG أو WebP بحجم لا يزيد على ٥ ميغابايت.', 'Choose a JPEG, PNG, or WebP image up to 5 MB.'));
            return;
        }
        const url = URL.createObjectURL(next);
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            if (version === request.current) onChange(next);
        } catch {
            if (version === request.current) setError(t('تعذّر قراءة الصورة. اختر صورة أخرى.', 'Could not read that image. Choose another one.'));
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    return <div className="draft-document" role="group" aria-label={label}>
        <strong>{label}</strong>
        <div className="draft-document-actions">
            <button type="button" className="file-action" disabled={busy} onClick={() => input.current.click()}>
                {file ? t('تغيير الصورة', 'Change image') : t('اختيار صورة', 'Choose image')}
            </button>
            {file && <button type="button" className="draft-secondary" disabled={busy} onClick={() => {
                request.current++;
                setError('');
                onChange(null);
            }}>{t('إزالة الصورة', 'Remove image')}</button>}
        </div>
        <input ref={input} hidden type="file" accept={formats.join(',')} data-draft-document={kind} aria-label={label} onChange={select} />
        {error && <Toast error onDismiss={() => setError('')}>{error}</Toast>}
        {file && preview && <button type="button" className="draft-thumbnail" aria-label={t('معاينة ', 'Preview ') + label}
            onClick={() => setViewing(true)}><img src={preview} alt="" /></button>}
        {viewing && preview && <div className="draft-viewer-shell">
            <Suspense fallback={<Skeleton variant="detail" label={t('جارٍ تحميل الصورة…', 'Loading image…')} />}>
                <Viewer kind={kind} name={label} source={preview} language={language} medicines={[]} live onClose={() => setViewing(false)} />
            </Suspense>
        </div>}
    </div>;
}
