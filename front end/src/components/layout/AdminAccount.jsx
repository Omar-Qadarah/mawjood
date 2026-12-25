import Toast from '../Toast.jsx';
import { createContext, useId, useRef, useState } from 'react';
import client from '../../services/api.js';
import AdminIcon from './AdminIcon.jsx';

export const AdminDrawerContext = createContext(null);

export default function AdminAccount({ labels, accountName, accountAvatar, loginUrl, logoutUrl, language, onProfile, drawer = false, mobile = false }) {
    const id = useId();
    const menu = useRef(null);
    const dialog = useRef(null);
    const trigger = useRef(null);
    const [failedAvatar, setFailedAvatar] = useState(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(false);

    function placeMenu(event) {
        const menuElement = menu.current;
        if (menuElement.matches(':popover-open')) return;

        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        const inset = language === 'ar' ? window.innerWidth - right : left;
        const side = Math.max(8, Math.min(inset, window.innerWidth - 184));
        menuElement.style.insetInlineStart = side + 'px';
        menuElement.style.insetBlockStart = mobile ? (bottom + 6) + 'px' : 'auto';
        menuElement.style.insetBlockEnd = mobile ? 'auto' : (window.innerHeight - top + 6) + 'px';
    }

    function confirmLogout() {
        menu.current?.hidePopover();
        setError(false);
        dialog.current.showModal();
    }

    async function signOut(event) {
        event.preventDefault();
        if (pending) return;
        setError(false);
        setPending(true);

        try {
            await client.post(logoutUrl, null, {
                validateStatus: status => (status >= 200 && status < 300) || status === 401,
            });
            const destination = new URL(loginUrl, window.location.href);
            destination.searchParams.set('lang', language);
            window.location.assign(destination.href);
        } catch {
            setError(true);
            setPending(false);
        }
    }

    return (
        <>
            {drawer ? <button ref={trigger} type="button" className="management-exit" onClick={confirmLogout}>
                <AdminIcon name="signOut" />{labels.logout}
            </button> : <>
            <button ref={trigger} type="button" className={mobile ? 'admin-outline admin-icon-button admin-mobile-account' : 'admin-account'}
                popoverTarget={id} aria-label={labels.accountMenu} onClick={placeMenu}>
                <span className="admin-account-avatar">
                    {accountAvatar && failedAvatar !== accountAvatar ? <img src={accountAvatar} alt="" onError={() => setFailedAvatar(accountAvatar)} /> : <AdminIcon name="account" />}
                </span>
                {!mobile && <span><strong>{labels.account}</strong><small dir="auto">{accountName}</small></span>}
            </button>
            <div className="admin-account-menu" id={id} ref={menu} popover="auto" aria-label={labels.accountMenu}>
                <button type="button" onClick={() => { menu.current.hidePopover(); onProfile(); }}><AdminIcon name="profile" />{labels.profile}</button>
                <button type="button" onClick={confirmLogout}><AdminIcon name="signOut" />{labels.logout}</button>
            </div>
            </>}
            <dialog className="admin-dialog" ref={dialog} aria-labelledby={id + '-title'}
                onCancel={event => { if (pending) event.preventDefault(); }} onClose={() => trigger.current?.focus()}>
                <form onSubmit={signOut}>
                    <h2 id={id + '-title'}>{labels.confirmLogout}</h2>
                    {error && <Toast error>{labels.logoutError}</Toast>}
                    <div className="admin-dialog-actions">
                        <button type="button" className="admin-outline" disabled={pending} onClick={() => dialog.current.close()}>{labels.cancel}</button>
                        <button type="submit" className="admin-outline admin-primary" aria-busy={pending} disabled={pending}>{labels.logout}</button>
                    </div>
                </form>
            </dialog>
        </>
    );
}
