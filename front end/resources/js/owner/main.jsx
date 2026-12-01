import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, signIn } from '../admin/api';
import { AuthLayout } from '../admin/AuthLayout';
import { PasswordField } from '../admin/PasswordField';
import { Reservations } from '../admin/Reservations';
import { TableFilterAccount } from '../admin/useSavedTableFilters';
import { Brand, Field, Notice, Status } from '../admin/ui';
import '../admin/admin.css';
import './owner.css';

function OwnerLogin({ onLogin }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setError('');
        setBusy(true);
        try {
            onLogin(await signIn({ email: form.get('email'), password: form.get('password'), remember: form.has('remember') }));
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <AuthLayout brandSubtitle="Pharmacy owner" title="Manage your pharmacy." subtitle="See reservations for the pharmacies you own.">
        <h2>Pharmacy owner sign in</h2>
        <Notice error>{error}</Notice>
        <form onSubmit={submit}>
            <Field label="Email"><input type="email" name="email" autoComplete="username" required /></Field>
            <PasswordField label="Password" name="password" autoComplete="current-password" required />
            <div className="login-options"><label className="checkbox"><input type="checkbox" name="remember" />Remember me</label></div>
            <button className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
    </AuthLayout>;
}

function OwnerWorkspace({ user, onSignOut }) {
    const [pharmacies, setPharmacies] = useState(null);
    const [selection, setSelection] = useState(null);
    const [accessError, setAccessError] = useState('');
    const [signOutError, setSignOutError] = useState('');
    const [signingOut, setSigningOut] = useState(false);

    useEffect(() => {
        const request = new AbortController();
        api('/pharmacy-operations/pharmacies', { signal: request.signal })
            .then(({ data }) => { if (!request.signal.aborted) setPharmacies(data); })
            .catch((error) => { if (!request.signal.aborted) setAccessError(error.message); });
        return () => request.abort();
    }, []);

    async function logout() {
        setSigningOut(true);
        setSignOutError('');
        try {
            await api('/auth/logout', { method: 'POST' });
            onSignOut();
        } catch (error) {
            setSignOutError(error.message);
            setSigningOut(false);
        }
    }

    const pharmacy = pharmacies?.find((entry) => entry.id === selection) ?? pharmacies?.[0];
    return <TableFilterAccount.Provider value={user.id}>
        <main className="owner-workspace">
            <header className="owner-header">
                <Brand subtitle="Pharmacy owner" />
                <div><span>{user.name}</span>
                    <button className="button secondary" type="button" onClick={logout} disabled={signingOut}>
                        {signingOut ? 'Signing out…' : 'Sign out'}
                    </button></div>
            </header>
            <Notice error>{accessError || signOutError}</Notice>
            {!pharmacy && !accessError && <Notice>Loading your pharmacies…</Notice>}
            {pharmacy && <>
                <section className="panel owner-pharmacy" aria-label="Selected pharmacy">
                    <Field label="Pharmacy"><select value={pharmacy.id} onChange={(event) => setSelection(Number(event.target.value))}>
                        {pharmacies.map((entry) => <option key={entry.id} value={entry.id}>{entry.name_en}</option>)}
                    </select></Field>
                    <p>{[pharmacy.city, pharmacy.governorate].filter(Boolean).filter((name, index, names) => names.indexOf(name) === index).join(' · ')}</p>
                    <Status status={pharmacy.status} />
                </section>
                <Reservations key={pharmacy.id} pharmacyId={pharmacy.id} />
            </>}
        </main>
    </TableFilterAccount.Provider>;
}

function OwnerApp() {
    const [user, setUser] = useState(undefined);

    useEffect(() => {
        const request = new AbortController();
        api('/auth/me', { signal: request.signal })
            .then(({ data }) => { if (!request.signal.aborted) setUser(data); })
            .catch(() => { if (!request.signal.aborted) setUser(null); });
        return () => request.abort();
    }, []);

    if (user === undefined) return <main className="loading" role="status">Loading Mawjood…</main>;
    if (!user) return <OwnerLogin onLogin={setUser} />;
    return <OwnerWorkspace key={user.id} user={user} onSignOut={() => setUser(null)} />;
}

createRoot(document.querySelector('#mawjood-owner')).render(<OwnerApp />);
