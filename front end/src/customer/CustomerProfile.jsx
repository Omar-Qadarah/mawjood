import useMobileLayout from './useMobileLayout';
import AppActions from '../pwa/AppActions';
import { rememberLanguage } from '../hooks/usePortalPreferences';
import CustomerIcon from './CustomerIcon';
import CustomerAccountMenu from './CustomerAccountMenu';
import Skeleton from '../components/Skeleton.jsx';
import { laravelSettings } from '../services/laravel.js';
import { displayEmail } from '../displayEmail.js';
import { useEffect, useRef, useState } from 'react';
import { Field, Icon, Modal, Notice, TablePopover } from '../admin/ui';
import { ProfilePhotoCrop } from '../admin/ProfilePhotoCrop';
import CustomerAccountSettings from './CustomerAccountSettings';
import { useAuth } from '../context/AuthContext';
import { getCustomerAddress } from '../services/customerAddress';
import { request } from '../services/laravel';
import CustomerSearchAddress from './CustomerSearchAddress';
import './customer-profile.css';

const arabic = laravelSettings.language === 'ar';
const language = arabic ? 'ar' : 'en';
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const copy = arabic ? {
    settings: 'الإعدادات', menu: 'قائمة الحساب', crop: 'قص الصورة', remove: 'إزالة الصورة',
    confirm: 'إزالة صورة الملف الشخصي؟', removeHelp: 'ستظهر الأحرف الأولى من اسمك في قائمة الحساب.', removed: 'تمت إزالة الصورة.',
    title: 'ملفي الشخصي', details: 'بيانات الحساب', photo: 'صورة الملف الشخصي',
    editName: 'تعديل الاسم', name: 'الاسم', saveName: 'حفظ الاسم', nameSaved: 'تم تحديث الاسم.',
    invalidName: 'أدخل اسمًا من ١ إلى ١٥٠ حرفًا.', nameError: 'تعذّر حفظ الاسم. حاول مرة أخرى.',
    choose: 'اختر صورة', change: 'تغيير الصورة', options: 'خيارات الحساب', save: 'حفظ الصورة', cancel: 'إلغاء',
    invalid: 'اختر صورة JPG أو PNG أو WebP لا تتجاوز 2 ميغابايت.',
    saving: 'جارٍ حفظ الصورة…', saved: 'تم تحديث صورة الملف الشخصي.',
    saveError: 'تعذّر حفظ الصورة. جرّب صورة أخرى أو أعد المحاولة.',
    address: 'العنوان المحفوظ', loading: 'جارٍ تحميل العنوان…', empty: 'لم تحفظ عنوانًا بعد.',
    addressError: 'تعذّر تحميل العنوان المحفوظ.',
} : {
    settings: 'Settings', menu: 'Account menu', crop: 'Crop photo', remove: 'Remove photo',
    confirm: 'Remove profile picture?', removeHelp: 'Your initials will appear in the account menu.', removed: 'Profile picture removed.',
    title: 'My profile', details: 'Account details', photo: 'Profile picture',
    editName: 'Edit name', name: 'Name', saveName: 'Save name', nameSaved: 'Name updated.',
    invalidName: 'Enter a name of 1 to 150 characters.', nameError: 'Could not save your name. Try again.',
    choose: 'Choose photo', change: 'Change photo', options: 'Account options', save: 'Save photo', cancel: 'Cancel',
    invalid: 'Choose a JPG, PNG or WebP image up to 2 MB.',
    saving: 'Saving photo…', saved: 'Profile picture updated.',
    saveError: 'Could not save the photo. Try another image or try again.',
    address: 'Saved address', loading: 'Loading address…', empty: 'No address saved.',
    addressError: 'Could not load the saved address.',
};

export default function CustomerProfile({ user, csrf, logout }) {
    const mobile = useMobileLayout();
    const { setUser } = useAuth();
    const input = useRef(null);
    const [address, setAddress] = useState(undefined);
    const [addressError, setAddressError] = useState(false);
    const [selectedPhoto, setSelectedPhoto] = useState(null);
    const [crop, setCrop] = useState(null);
    const [dialog, setDialog] = useState(null);
    const settings = new URLSearchParams(window.location.search).get('section') === 'settings';
    const [saving, setSaving] = useState(false);
    const [nameError, setNameError] = useState('');
    const [photoError, setPhotoError] = useState('');
    const [profileStatus, setProfileStatus] = useState('');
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

    function renderSavedProfile(data) {
        setUser(data);
        window.dispatchEvent(new CustomEvent('mawjood:customer-profile-updated', { detail: data }));
    }

    async function saveName(event) {
        event.preventDefault();
        if (saving) return;
        const name = new FormData(event.currentTarget).get('name').trim();
        if (!name) return setNameError(copy.invalidName);
        setSaving(true);
        setNameError('');
        try {
            const { data } = await request('/customer/profile/name', { method: 'PATCH', body: { name } });
            renderSavedProfile(data);
            setProfileStatus(copy.nameSaved);
            setDialog(null);
        } catch (error) {
            setNameError(error.status === 422 ? copy.invalidName : copy.nameError);
        } finally {
            setSaving(false);
        }
    }

    function selectPhoto(event) {
        const file = event.currentTarget.files[0];
        event.currentTarget.value = '';
        if (!file) return;

        setProfileStatus('');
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
            renderSavedProfile(data);
            setSelectedPhoto(null);
            setCrop(null);
            setProfileStatus(copy.saved);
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
            renderSavedProfile(data);
            setProfileStatus(copy.removed);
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
            {settings && <a className="profile-mobile-back" href={profileUrl}><CustomerIcon name="chevron" />{copy.title}</a>}
            <button type="button" className="button secondary customer-account-mobile-toggle" aria-haspopup="dialog"
                onClick={() => setDialog('menu')}><Icon name="menu" />{copy.menu}</button>
        </div>
        <div className="customer-account-layout">
            <aside>{accountNav}</aside>
            {settings ? <CustomerAccountSettings arabic={arabic} /> : <div className="customer-profile-grid">
                <section className="customer-profile-card" aria-labelledby="customer-profile-details">
                    <h2 id="customer-profile-details"><Icon name="customers" />{copy.details}</h2>
                    <form className="customer-profile-photo" onSubmit={savePhoto}>
                        <div className="customer-profile-identity">
                            <div className="customer-profile-avatar">
                                {image && image !== failedImage
                                    ? <img src={image} alt={copy.photo} onError={() => setFailedImage(image)} />
                                    : <span aria-hidden="true">{initials}</span>}
                            </div>
                            <div className="customer-profile-identity-text">
                                <span className="profile-mobile-title">{copy.details}</span>
                                <strong><bdi>{user.name}</bdi></strong>
                                <p><bdi>{displayEmail(user.email)}</bdi></p>
                            </div>
                            <input ref={input} type="file" accept={imageTypes.join(',')} onChange={selectPhoto} hidden />
                            <TablePopover icon={mobile ? 'edit' : 'more'} label={copy.options} variant="customer-profile-options">
                                {close => <>
                                    <button type="button" disabled={saving} aria-haspopup="dialog"
                                        onClick={() => { close(); setNameError(''); setProfileStatus(''); setDialog('name'); }}>
                                        <Icon name="customers" />{copy.editName}
                                    </button>
                                    <button type="button" className="file-action" disabled={saving} onClick={() => { close(); input.current.click(); }}>
                                        <Icon name="edit" />{original ? copy.change : copy.choose}
                                    </button>
                                    {original && <button type="button" disabled={saving} aria-haspopup="dialog" onClick={() => { close(); setDialog('crop'); }}>
                                        <Icon name="crop" />{copy.crop}
                                    </button>}
                                    {user.avatar_url && !selectedPhoto && !crop && <button type="button" className="customer-profile-danger"
                                        disabled={saving} aria-haspopup="dialog" onClick={() => { close(); setPhotoError(''); setDialog('remove'); }}>
                                        <Icon name="delete" />{copy.remove}
                                    </button>}
                                </>}
                            </TablePopover>
                        </div>
                        {(selectedPhoto || crop) && <div className="customer-profile-actions customer-profile-photo-draft">
                            <button type="submit" className="button primary" aria-busy={saving} disabled={saving}>
                                <Icon name="check" />{saving ? copy.saving : copy.save}
                            </button>
                            <button type="button" className="button secondary" disabled={saving}
                                onClick={() => { setSelectedPhoto(null); setCrop(null); setPhotoError(''); }}><Icon name="close" />{copy.cancel}</button>
                        </div>}
                    </form>
                    <Notice error onDismiss={() => setPhotoError('')}>{dialog !== 'remove' && photoError}</Notice>
                    <Notice onDismiss={() => setProfileStatus('')}>{profileStatus}</Notice>
                </section>
                <section className="customer-profile-card customer-profile-address" aria-labelledby="customer-profile-address">
                    <div>
                        <h2 id="customer-profile-address"><Icon name="location" />{copy.address}</h2>
                        <Notice error>{addressError && copy.addressError}</Notice>
                        {address === undefined && !addressError && <Skeleton variant="compact" label={copy.loading} />}
                        {address === null && <p>{copy.empty}</p>}
                        {address && <address><bdi>{[address.city, address.street, address.building].filter(Boolean).join(arabic ? '، ' : ', ')}</bdi></address>}
                    </div>
                    <CustomerSearchAddress manage savedAddress={address} onSaved={data => { setAddress(data); setAddressError(false); }} />
                </section>
                {mobile && <div className="customer-profile-card profile-mobile-links">
                    <a href={'/my-profile?lang=' + (arabic ? 'en' : 'ar')}
                        onClick={() => rememberLanguage(arabic ? 'en' : 'ar')}>
                        <CustomerIcon name="globe" />{arabic ? 'اللغة' : 'Language'}
                        <small>{arabic ? 'العربية' : 'English'}</small><CustomerIcon name="chevron" />
                    </a>
                    <AppActions language={language} notifications notificationsOnly notificationIcon={active => <CustomerIcon name={active ? "bell" : "bellOff"} />} />
                    <a href={profileUrl + '&section=settings'}>
                        <CustomerIcon name="controls" />{arabic ? 'إعدادات الحساب' : 'Account settings'}<CustomerIcon name="chevron" />
                    </a>
                    <a href={'/?lang=' + language + '#home-pickup'}>
                        <CustomerIcon name="help" />{arabic ? 'المساعدة والأسئلة الشائعة' : 'Help and FAQs'}<CustomerIcon name="chevron" />
                    </a>
                    <CustomerAccountMenu signOutOnly role="customer" {...{ language, csrf, logout }} />
                </div>}
            </div>}
        </div>
        {dialog === 'name' && <Modal title={copy.editName} onClose={() => { if (!saving) setDialog(null); }}>
            <form className="customer-account-form" onSubmit={saveName}>
                <Field label={copy.name}>
                    <input name="name" defaultValue={user.name} dir="auto" autoComplete="name" required maxLength={150} disabled={saving} />
                </Field>
                <Notice error onDismiss={() => setNameError('')}>{nameError}</Notice>
                <footer className="form-actions">
                    <button type="button" className="button secondary" disabled={saving} onClick={() => setDialog(null)}>{copy.cancel}</button>
                    <button className="button primary" type="submit" aria-busy={saving} disabled={saving}><Icon name="check" />{copy.saveName}</button>
                </footer>
            </form>
        </Modal>}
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
            <Notice error onDismiss={() => setPhotoError('')}>{photoError}</Notice>
            <footer className="form-actions">
                <button type="button" className="button secondary" disabled={saving} onClick={() => setDialog(null)}><Icon name="close" />{copy.cancel}</button>
                <button type="button" className="button danger" disabled={saving} onClick={removePhoto}><Icon name="delete" />{copy.remove}</button>
            </footer>
        </Modal>}
    </>;
}
