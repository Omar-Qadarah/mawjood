import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { Field, Modal, Notice } from './ui';
import { NewPasswordFields, useNewPassword } from './NewPasswordFields';
import { PasswordField } from './PasswordField';
import { ProfilePhotoCrop } from './ProfilePhotoCrop';

export function ProfileSettings({ user, onUpdated, endpoint = '/admin/profile', showSignInEmail = false }) {
    const [feedback, setFeedback] = useState({});
    const [saving, setSaving] = useState('');
    const [passwordFormVersion, setPasswordFormVersion] = useState(0);
    const passwordSetup = useNewPassword();
    const [previewUrl, setPreviewUrl] = useState(null);
    const [enlarged, setEnlarged] = useState(false);
    const [cropping, setCropping] = useState(false);
    const [crop, setCrop] = useState(null);
    const [usingOriginal, setUsingOriginal] = useState(false);
    const photoUrl = useRef(null);
    const photoInput = useRef(null);
    const previewButton = useRef(null);

    useEffect(() => () => {
        if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
    }, []);

    useEffect(() => {
        if (crop) return () => URL.revokeObjectURL(crop.url);
    }, [crop]);

    function previewPhoto(file) {
        setCrop(null);
        setUsingOriginal(false);
        if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
        photoUrl.current = file ? URL.createObjectURL(file) : null;
        setPreviewUrl(photoUrl.current);
    }

    function cancelPhotoPreview() {
        photoInput.current.value = '';
        previewPhoto(null);
        photoInput.current.focus();
    }

    function closeEnlargedPreview() {
        setEnlarged(false);
        setCropping(false);
        requestAnimationFrame(() => previewButton.current?.focus());
    }

    function applyCrop(file, settings) {
        setCrop({ file, settings, url: URL.createObjectURL(file) });
        closeEnlargedPreview();
    }

    function useOriginal() {
        setCrop(null);
        setUsingOriginal(!previewUrl && Boolean(user.avatar_crop_settings));
    }

    const original = previewUrl ?? user.avatar_original_url ?? user.avatar_url;
    const displayedPreview = crop?.url ?? previewUrl ?? (usingOriginal ? original : null);
    const viewingSavedPhoto = !displayedPreview && Boolean(user.avatar_url);
    const canUseOriginal = Boolean(crop || (!previewUrl && !usingOriginal && user.avatar_crop_settings));

    async function save(event, section) {
        event.preventDefault();
        if (section === 'password' && !passwordSetup.ready) return;

        const form = event.currentTarget;
        const data = new FormData(form);
        setSaving(section);
        setFeedback({});
        try {
            if (section === 'profile') {
                if (!data.get('avatar')?.size) data.delete('avatar');
                if (crop) {
                    data.set('avatar_crop', crop.file);
                    for (const [key, value] of Object.entries(crop.settings)) {
                        data.set('avatar_crop_settings[' + key + ']', value);
                    }
                } else if (usingOriginal) {
                    data.set('avatar_use_original', '1');
                }
                if (!data.has('avatar') && (crop || usingOriginal)) {
                    data.set('avatar_source_version', user.avatar_source_version);
                }
                const { data: updated } = await api(endpoint, { method: 'POST', body: data });
                onUpdated(updated);
                previewPhoto(null);
            } else {
                await api(endpoint + '/password', { method: 'PATCH', body: Object.fromEntries(data) });
                passwordSetup.reset();
                setPasswordFormVersion((version) => version + 1);
            }
            form.reset();
            setFeedback({ section, message: section === 'profile' ? 'Profile saved.' : 'Password changed.' });
        } catch (exception) {
            setFeedback({ section, error: true, message: exception.message });
        } finally {
            setSaving('');
        }
    }

    return <section aria-labelledby="profile-heading">
        <header className="page-heading"><h1 id="profile-heading">Profile settings</h1></header>
        <div className="profile-grid">
            <form className="panel profile-form" onSubmit={(event) => save(event, 'profile')} aria-label="Profile details">
                <h2>Profile details</h2>
                {feedback.section === 'profile' && <Notice error={feedback.error}>{feedback.message}</Notice>}
                <Field label="Name"><input key={user.name} name="name" defaultValue={user.name} autoComplete="name" maxLength={150} required /></Field>
                {showSignInEmail && <div className="field profile-sign-in"><span>Sign-in email</span><p>{user.email || '—'}</p></div>}
                <div className="profile-photo">
                    {displayedPreview || user.avatar_url ? <button ref={previewButton} className="avatar profile-avatar profile-preview-button" type="button"
                        aria-label={displayedPreview ? "Enlarge photo preview" : "View current profile photo full screen"}
                        disabled={saving === 'profile'} aria-haspopup="dialog" onClick={() => setEnlarged(true)}>
                        <img src={displayedPreview ?? user.avatar_url} alt="" />
                    </button> : <span className="avatar profile-avatar">{user.name?.slice(0, 1).toUpperCase()}</span>}
                    <div className="profile-photo-control">
                        <Field label="Profile photo"><input ref={photoInput} type="file" name="avatar" accept="image/jpeg,image/png,image/webp" aria-describedby="profile-photo-help"
                            disabled={saving === 'profile'} onChange={event => previewPhoto(event.target.files[0])} /></Field>
                        <p id="profile-photo-help" aria-live="polite">{displayedPreview ? "Select the preview to enlarge or crop it. Save profile to apply." : "JPEG, PNG, or WebP up to 2 MB."}</p>
                        {displayedPreview && <button className="button small secondary" type="button" aria-label="Cancel photo preview"
                            disabled={saving === 'profile'} onClick={cancelPhotoPreview}>Cancel</button>}
                    </div>
                </div>
                <button className="button primary" disabled={Boolean(saving)}>{saving === 'profile' ? 'Saving…' : 'Save profile'}</button>
            </form>
            <form key={passwordFormVersion} className="panel profile-form" onSubmit={(event) => save(event, 'password')} aria-label="Change password">
                <h2>Change password</h2>
                {feedback.section === 'password' && <Notice error={feedback.error}>{feedback.message}</Notice>}
                <PasswordField label="Current password" name="current_password" autoComplete="current-password" required />
                <NewPasswordFields setup={passwordSetup} passwordLabel="New password" confirmationLabel="Confirm new password" />
                <button className="button primary" disabled={Boolean(saving) || !passwordSetup.ready}>
                    {saving === 'password' ? 'Changing…' : 'Change password'}
                </button>
            </form>
        </div>
        {enlarged && (displayedPreview || user.avatar_url) && <Modal
            title={cropping ? "Crop photo" : viewingSavedPhoto ? "Current profile photo" : "Photo preview"}
            onClose={closeEnlargedPreview}>
            {cropping ? <ProfilePhotoCrop source={original}
                initialCrop={crop?.settings ?? (!previewUrl && !usingOriginal ? user.avatar_crop_settings : null)}
                onApply={applyCrop} onBack={() => setCropping(false)} /> : <>
                <img className={viewingSavedPhoto ? "profile-current-image" : "profile-preview-image"}
                    src={displayedPreview ?? user.avatar_url} alt={viewingSavedPhoto ? "Current profile photo" : "New profile photo"} />
                <footer className="form-actions">
                    {canUseOriginal && <button className="button secondary" type="button" onClick={useOriginal}>Use original</button>}
                    <button className="button secondary" type="button" onClick={() => setCropping(true)}>Crop photo</button>
                </footer>
            </>}
        </Modal>}
    </section>;
}
