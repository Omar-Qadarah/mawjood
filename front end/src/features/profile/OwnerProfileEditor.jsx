import Toast from '../../components/Toast.jsx';
import { lazy, Suspense, useEffect, useState } from 'react';
import { updateProfile } from '../../services/profile.js';
import OwnerProfileDialog from './OwnerProfileDialog.jsx';

const loadCrop = () => import('../../admin/ProfilePhotoCrop.jsx');
const PhotoCrop = lazy(() => loadCrop().then(module => ({ default: module.ProfilePhotoCrop })));
const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];

function useObjectUrl(file) {
    const [url, setUrl] = useState(null);
    useEffect(() => {
        if (!file) { setUrl(null); return; }
        const local = URL.createObjectURL(file);
        setUrl(local);
        return () => URL.revokeObjectURL(local);
    }, [file]);
    return url;
}

export default function OwnerProfileEditor({ user, language, onClose, onSaved, owner = true }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [name, setName] = useState(user.name || '');
    const [file, setFile] = useState(null);
    const [crop, setCrop] = useState(null);
    const [cropping, setCropping] = useState(false);
    const [useOriginal, setUseOriginal] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const fileUrl = useObjectUrl(file);
    const cropUrl = useObjectUrl(crop?.file);
    const original = fileUrl || user.avatar_original_url || user.avatar_url;
    const preview = cropUrl || fileUrl || (useOriginal ? original : user.avatar_url);
    const canCrop = Boolean(original && (file || user.avatar_source_version));

    function pick(event) {
        const newFile = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!newFile) return;
        if (!acceptedTypes.includes(newFile.type) || newFile.size > 2 * 1024 * 1024) {
            setError('invalid-file');
            return;
        }
        setError(null);
        setFile(newFile);
        setCrop(null);
        setUseOriginal(false);
        setCropping(true);
    }

    function changeOriginal() {
        setCrop(null);
        setUseOriginal(Boolean(!file && user.avatar_crop_settings));
    }

    async function save(event) {
        event.preventDefault();
        if (busy || cropping) return;
        if (!name.trim()) { setError('name'); return; }
        setBusy(true);
        setError(null);
        const data = new FormData();
        data.append('name', name.trim());
        if (file) data.append('avatar', file);
        if (crop) {
            data.append('avatar_crop', crop.file);
            Object.entries(crop.settings).forEach(([key, value]) => data.append('avatar_crop_settings[' + key + ']', String(value)));
        } else if (useOriginal) data.append('avatar_use_original', '1');
        if (!file && (crop || useOriginal)) data.append('avatar_source_version', user.avatar_source_version);

        try {
            const result = await updateProfile(owner, data);
            if (!result?.data) throw new Error('Invalid profile response');
            onSaved(result.data);
        } catch (exception) {
            const fields = exception.validationErrors || {};
            if ([401, 419].includes(exception.status)) setError('session');
            else if (exception.status === 409) setError('stale');
            else if (exception.status === 413) setError('invalid-file');
            else if (fields.avatar_crop || fields.avatar_crop_settings) setError('invalid-crop');
            else if (fields.avatar) setError('invalid-file');
            else if (fields.name) setError('name');
            else setError('save');
        } finally { setBusy(false); }
    }

    const messages = {
        'invalid-file': t('اختر صورة بصيغة JPEG أو PNG أو WebP لا يتجاوز حجمها ٢ ميغابايت.', 'Choose a JPEG, PNG or WebP image up to 2 MB.'),
        'image': t('تعذّر فتح الصورة. جرّب صورة أخرى.', 'Could not open the photo. Try a different image.'),
        name: t('أدخل اسمك.', 'Enter your name.'),
        stale: t('تغيّرت الصورة الأصلية. أعد تحميل الصفحة أو اختر صورة جديدة.', 'The original photo changed. Reload the page or choose a new image.'),
        'invalid-crop': t('تعذّر حفظ الصورة المقصوصة. أعد قصّها أو استخدم الصورة الأصلية.', 'Could not save the cropped photo. Crop it again or use the original.'),
        session: t('انتهت الجلسة. سجّل الدخول مجددًا لإكمال التعديل.', 'Your session expired. Sign in again to complete the update.'),
        save: t('تعذّر حفظ الملف الشخصي. حاول مرة أخرى.', 'Could not save the profile. Try again.'),
    };

    return <OwnerProfileDialog title={t('تعديل الملف', 'Edit profile')} closeLabel={t('إغلاق', 'Close')} busy={busy} onClose={onClose} iconClose={!owner}>
        <form onSubmit={save}>
            <label className="owner-profile-field">
                <span>{t('الاسم', 'Name')}</span>
                <input data-dialog-focus name="name" dir="auto" autoComplete="name" maxLength={150} required value={name}
                    disabled={busy} onChange={event => setName(event.target.value)} />
            </label>
            {cropping && original ? <Suspense fallback={<p role="status">{t('جارٍ تحميل محرّر الصورة…', 'Loading photo editor…')}</p>}>
                <PhotoCrop source={original} arabic={language === 'ar'}
                    initialCrop={crop?.settings || (!file && !useOriginal ? user.avatar_crop_settings : null)}
                    onBack={() => setCropping(false)}
                    onApply={(cropped, settings) => { setCrop({ file: cropped, settings }); setUseOriginal(false); setCropping(false); }} />
            </Suspense> : <>
                <div className="owner-avatar-preview">
                    {preview && error !== 'image' ? <img src={preview} alt={t('معاينة الصورة الشخصية', 'Profile photo preview')}
                        onError={() => setError('image')} /> : <span className="owner-profile-avatar" aria-hidden="true">{name.trim().slice(0, 1).toUpperCase() || '•'}</span>}
                </div>
                <div className="owner-profile-photo-actions">
                    <label className="file-action owner-profile-upload">
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4" /></svg>{t('اختيار صورة', 'Choose photo')}
                        <input type="file" aria-label={t('اختيار صورة', 'Choose photo')} accept={acceptedTypes.join(',')} disabled={busy} onChange={pick} />
                    </label>
                    {canCrop && error !== 'image' && <button type="button" className="owner-profile-outline" disabled={busy}
                        onClick={() => { setError(null); setCropping(true); }}>{t('قص الصورة', 'Crop photo')}</button>}
                    {!useOriginal && (crop || (!file && user.avatar_crop_settings)) &&
                        <button type="button" className="owner-profile-outline" disabled={busy} onClick={changeOriginal}>{t('استخدام الصورة الأصلية', 'Use original')}</button>}
                    {file && <button type="button" className="owner-profile-outline" disabled={busy}
                        onClick={() => { setFile(null); setCrop(null); setError(null); }}>{t('إلغاء اختيار الصورة', 'Cancel photo selection')}</button>}
                </div>
                <small>{t('JPEG أو PNG أو WebP، حتى ٢ ميغابايت.', 'JPEG, PNG or WebP, up to 2 MB.')}</small>
            </>}
            {error && <Toast error onDismiss={() => { if (error !== 'image') setError(null); }}>{messages[error]}</Toast>}
            <button type="submit" className="owner-profile-primary owner-profile-submit" aria-busy={busy} data-error={Boolean(error)} disabled={busy || cropping || (Boolean(file) && error === 'image')}>
                {busy ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ', 'Save')}
            </button>
        </form>
    </OwnerProfileDialog>;
}
