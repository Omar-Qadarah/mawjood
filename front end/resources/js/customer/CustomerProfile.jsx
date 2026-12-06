import { useEffect, useRef, useState } from 'react';
import { Details, Icon, Modal, Notice } from '../admin/ui';
import { ProfilePhotoCrop } from '../admin/ProfilePhotoCrop';
import CustomerAccountSettings from './CustomerAccountSettings';
import { useAuth } from '../context/AuthContext';
import { getCustomerAddress } from '../services/customerAddress';
import { request } from '../services/laravel';
import CustomerSearchAddress from './CustomerSearchAddress';
import './customer-profile.css';

const arabic = document.documentElement.lang === 'ar';
const language = arabic ? 'ar' : 'en';
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const copy = arabic ? {
    settings: 'الإعدادات', menu: 'قائمة الحساب', crop: 'قص الصورة', remove: 'إزالة الصورة',
    confirm: 'إزالة صورة الملف الشخصي؟', removeHelp: 'ستظهر الأحرف الأولى من اسمك في قائمة الحساب.', removed: 'تمت إزالة الصورة.',
    title: 'ملفي الشخصي', details: 'بيانات الحساب', photo: 'صورة الملف الشخصي',
    choose: 'اختر صورة', change: 'تغيير الصورة', save: 'حفظ الصورة', cancel: 'إلغاء',
    formats: 'JPG أو PNG أو WebP، بحجم لا يتجاوز 2 ميغابايت.',
    invalid: 'اختر صورة JPG أو PNG أو WebP لا تتجاوز 2 ميغابايت.',
    saving: 'جارٍ حفظ الصورة…', saved: 'تم تحديث صورة الملف الشخصي.',
    saveError: 'تعذّر حفظ الصورة. جرّب صورة أخرى أو أعد المحاولة.',
    name: 'الاسم', email: 'البريد الإلكتروني', address: 'العنوان المحفوظ',
    addressHelp: 'يُستخدم هذا العنوان للعثور على الصيدليات القريبة عند البحث.',
    loading: 'جارٍ تحميل العنوان…', empty: 'لم تحفظ عنوانًا بعد. يمكنك البحث حسب المدينة.',
    addressError: 'تعذّر تحميل العنوان المحفوظ.', reservations: 'حجوزاتي', search: 'البحث عن الأدوية',
} : {
    settings: 'Settings', menu: 'Account menu', crop: 'Crop photo', remove: 'Remove photo',
    confirm: 'Remove profile picture?', removeHelp: 'Your initials will appear in the account menu.', removed: 'Profile picture removed.',
    title: 'My profile', details: 'Account details', photo: 'Profile picture',
    choose: 'Choose photo', change: 'Change photo', save: 'Save photo', cancel: 'Cancel',
    formats: 'JPG, PNG or WebP, up to 2 MB.',
    invalid: 'Choose a JPG, PNG or WebP image up to 2 MB.',
    saving: 'Saving photo…', saved: 'Profile picture updated.',
    saveError: 'Could not save the photo. Try another image or try again.',
    name: 'Name', email: 'Email', address: 'Saved address',
    addressHelp: 'Medicine Search uses this address to find nearby pharmacies.',
    loading: 'Loading address…', empty: 'No address saved. You can still search by city.',
    addressError: 'Could not load the saved address.', reservations: 'My reservations', search: 'Search medicines',
};

export default function CustomerProfile({ user }) {
    const { setUser } = useAuth();
    const input = useRef(null);
    const [address, setAddress] = useState(undefined);
    const [addressError, setAddressError] = useState(false);
    const [selectedPhoto, setSelectedPhoto] = useState(null);
    const [crop, setCrop] = useState(null);
    const [dialog, setDialog] = useState(null);
    const settings = new URLSearchParams(window.location.search).get('section') === 'settings';
    const [saving, setSaving] = useState(false);
    const [photoError, setPhotoError] = useState('');
    const [photoStatus, setPhotoStatus] = useState('');
    const [failedImage, setFailedImage] = useState(null);
    const preview = selectedPhoto?.preview;
    const image = crop?.preview || preview || user.avatar_url;
    const original = preview || user.avatar_original_url || user.avatar_url;
    const initials = user.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();

    useEffect(() => {
        const controller = new AbortController();
        getCustomerAddress(controller.signal).then(({ data }) => {
            if (!controller.signal.aborted) setAddress(data);
        }).catch(() => {
            if (!controller.signal.aborted) setAddressError(true);
        });
        return () => controller.abort();
    }, []);

    useEffect(() => () => {
        if (preview) URL.revokeObjectURL(preview);
    }, [preview]);

    useEffect(() => () => {
        if (crop) URL.revokeObjectURL(crop.preview);
    }, [crop]);

    function renderSavedPhoto(data) {
        setUser(data);
        const avatar = document.querySelector('.customer-header [data-account-avatar]');
        const fallback = document.querySelector('.customer-header [data-account-avatar-fallback]');
        if (!avatar || !fallback) return;

        if (data.avatar_url) avatar.src = data.avatar_url;
        else avatar.removeAttribute('src');
        avatar.hidden = !data.avatar_url;
        fallback.toggleAttribute('hidden', Boolean(data.avatar_url));
    }

    function selectPhoto(event) {
        const file = event.currentTarget.files[0];
        event.currentTarget.value = '';
        if (!file) return;

        setPhotoStatus('');
        setCrop(null);
        if (!imageTypes.includes(file.type) || file.size === 0 || file.size > 2 * 1024 * 1024) {
            setSelectedPhoto(null);
            setPhotoError(copy.invalid);
            return;
        }

        setPhotoError('');
        setSelectedPhoto({ file, preview: URL.createObjectURL(file) });
    }

    async function savePhoto(event) {
        event.preventDefault();
        if ((!selectedPhoto && !crop) || saving) return;

        setSaving(true);
        setPhotoError('');
        const form = new FormData();
        if (selectedPhoto) form.append('avatar', selectedPhoto.file);
        if (crop) {
            form.append('avatar_crop', crop.file);
            for (const [key, value] of Object.entries(crop.settings)) {
                form.append('avatar_crop_settings[' + key + ']', value);
            }
            if (!selectedPhoto) form.append('avatar_source_version', user.avatar_source_version);
        }
        try {
            const { data } = await request('/customer/profile/avatar', { method: 'POST', body: form });
            renderSavedPhoto(data);
            setSelectedPhoto(null);
            setCrop(null);
            setPhotoStatus(copy.saved);
        } catch {
            setPhotoError(copy.saveError);
        } finally {
            setSaving(false);
        }
    }

    async function removePhoto() {
        setSaving(true);
        setPhotoError('');
        try {
            const { data } = await request('/customer/profile/avatar', { method: 'DELETE' });
            renderSavedPhoto(data);
            setPhotoStatus(copy.removed);
            setDialog(null);
        } catch {
            setPhotoError(copy.saveError);
        } finally {
            setSaving(false);
        }
    }

    const profileUrl = '/my-profile?lang=' + language;
    const accountNav = <nav className="customer-account-sidebar" aria-label={copy.menu}>
        <a href={profileUrl} aria-current={!settings ? 'page' : undefined}><Icon name="customers" />{copy.title}</a>
        <a href={profileUrl + '&section=settings'} aria-current={settings ? 'page' : undefined}><Icon name="profile" />{copy.settings}</a>
    </nav>;

    return <>
        <div className="customer-profile-heading">
            <h1>{settings ? copy.settings : copy.title}</h1>
            <div className="customer-profile-actions">
                <button type="button" className="button secondary customer-account-mobile-toggle" aria-haspopup="dialog"
                    onClick={() => setDialog('menu')}><Icon name="menu" />{copy.menu}</button>
                <a className="button secondary" href={'/my-reservations?lang=' + language}><Icon name="reservations" />{copy.reservations}</a>
            </div>
        </div>
        <div className="customer-account-layout">
            <aside>{accountNav}</aside>
            {settings ? <CustomerAccountSettings arabic={arabic} /> : <div className="customer-profile-grid">
            <section className="customer-profile-card" aria-labelledby="customer-profile-details">
                <h2 id="customer-profile-details"><Icon name="customers" />{copy.details}</h2>
                <form className="customer-profile-photo" onSubmit={savePhoto}>
                    <div className="customer-profile-avatar">
                        {image && image !== failedImage
                            ? <img src={image} alt={copy.photo} onError={() => setFailedImage(image)} />
                            : <span aria-hidden="true">{initials}</span>}
                    </div>
                    <div className="customer-profile-photo-controls">
                        <h3>{copy.photo}</h3>
                        <p>{copy.formats}</p>
                        <input ref={input} type="file" accept={imageTypes.join(',')} onChange={selectPhoto} hidden />
                        <div className="customer-profile-actions">
                            <button type="button" className="button secondary" disabled={saving}
                                onClick={() => input.current.click()}><Icon name="edit" />{image ? copy.change : copy.choose}</button>
                            {original && <button type="button" className="button secondary" disabled={saving} aria-haspopup="dialog"
                                onClick={() => setDialog('crop')}><Icon name="crop" />{copy.crop}</button>}
                            {(selectedPhoto || crop) && <>
                                <button type="submit" className="button primary" disabled={saving}>
                                    <Icon name="check" />{saving ? copy.saving : copy.save}
                                </button>
                                <button type="button" className="button secondary" disabled={saving}
                                    onClick={() => { setSelectedPhoto(null); setCrop(null); setPhotoError(''); }}><Icon name="close" />{copy.cancel}</button>
                            </>}
                        </div>
                        {user.avatar_url && !selectedPhoto && !crop && <button type="button" className="button secondary customer-profile-danger"
                            disabled={saving} aria-haspopup="dialog" onClick={() => { setPhotoError(''); setDialog('remove'); }}>
                            <Icon name="delete" />{copy.remove}
                        </button>}
                    </div>
                </form>
                <Notice error>{photoError}</Notice>
                <Notice>{photoStatus}</Notice>
                <Details values={{ [copy.name]: <bdi>{user.name}</bdi>, [copy.email]: <bdi>{user.email}</bdi> }} />
            </section>
            <section className="customer-profile-card" aria-labelledby="customer-profile-address">
                <div>
                    <h2 id="customer-profile-address"><Icon name="location" />{copy.address}</h2>
                    <p>{copy.addressHelp}</p>
                </div>
                <Notice error>{addressError && copy.addressError}</Notice>
                {address === undefined && !addressError && <p role="status">{copy.loading}</p>}
                {address === null && <p className="customer-profile-address-empty">{copy.empty}</p>}
                {address && <address dir="auto">{[address.city, address.street, address.building].filter(Boolean).join(arabic ? '، ' : ', ')}</address>}
                <div className="customer-profile-actions">
                    <CustomerSearchAddress manage savedAddress={address} onSaved={data => { setAddress(data); setAddressError(false); }} />
                    <a className="button secondary" href={'/reserve?lang=' + language}><Icon name="search" />{copy.search}</a>
                </div>
            </section>
            </div>}
        </div>
        {dialog === 'menu' && <Modal title={copy.menu} onClose={() => setDialog(null)}>
            <div className="customer-account-mobile-nav">{accountNav}</div>
        </Modal>}
        {dialog === 'crop' && original && <Modal title={copy.crop} onClose={() => setDialog(null)}>
            <div className="customer-profile-crop">
                <ProfilePhotoCrop arabic={arabic} source={original} initialCrop={crop?.settings ?? (!preview ? user.avatar_crop_settings : null)}
                    onApply={(file, settings) => { setCrop({ file, settings, preview: URL.createObjectURL(file) }); setDialog(null); }}
                    onBack={() => setDialog(null)} />
            </div>
        </Modal>}
        {dialog === 'remove' && <Modal title={copy.confirm} onClose={() => { if (!saving) setDialog(null); }}>
            <p>{copy.removeHelp}</p>
            <Notice error>{photoError}</Notice>
            <footer className="form-actions">
                <button type="button" className="button secondary" disabled={saving} onClick={() => setDialog(null)}><Icon name="close" />{copy.cancel}</button>
                <button type="button" className="button secondary customer-profile-danger" disabled={saving} onClick={removePhoto}><Icon name="delete" />{copy.remove}</button>
            </footer>
        </Modal>}
    </>;
}
