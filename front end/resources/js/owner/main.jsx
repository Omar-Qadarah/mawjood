import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, signIn } from '../admin/api';
import { AuthLayout } from '../admin/AuthLayout';
import { PasswordField } from '../admin/PasswordField';
import { PharmacyForm } from '../admin/PharmacyForm';
import { Inventory } from '../admin/Inventory';
import { OwnerOverview } from './OwnerOverview';
import { OwnerPharmacyEditor } from './OwnerPharmacyEditor';
import { Reservations } from '../admin/Reservations';
import { TableFilterAccount } from '../admin/useSavedTableFilters';
import { ProfileSettings } from '../admin/ProfileSettings';
import { Sidebar } from '../admin/Sidebar';
import { Field, Notice, Status } from '../admin/ui';
import '../admin/admin.css';
import './owner.css';

function OwnerLogin({ onLogin, sessionExpired }) {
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

    return <AuthLayout brandSubtitle="Pharmacy owner" title="Manage your pharmacy." subtitle="Manage reservations and stock for the pharmacies you own.">
        <h2>Pharmacy owner sign in</h2>
        <Notice>{sessionExpired ? 'Your session ended. Sign in to continue.' : ''}</Notice>
        <Notice error>{error}</Notice>
        <form onSubmit={submit}>
            <Field label="Email"><input type="email" name="email" autoComplete="username" required /></Field>
            <PasswordField label="Password" name="password" autoComplete="current-password" required />
            <div className="login-options"><label className="checkbox"><input type="checkbox" name="remember" />Remember me</label></div>
            <button className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <a className="button secondary login-switch" href="/signup?from=owner">Create a customer account</a>
    </AuthLayout>;
}

const ownerNavigation = [['overview', 'Overview'], ['reservations', 'Reservations'], ['inventory', 'Inventory']];
const ownerSections = ['overview', 'reservations', 'inventory', 'pending', 'low', 'expiring', 'profile'];

function currentSection() {
    const section = window.location.hash.slice(1);
    return ownerSections.includes(section) ? section : 'overview';
}

function OwnerWorkspace({ user, onSignOut, onUpdated }) {
    const [pharmacies, setPharmacies] = useState(null);
    const [selection, setSelection] = useState(null);
    const [section, setSection] = useState(currentSection);
    const [accessError, setAccessError] = useState('');
    const [signOutError, setSignOutError] = useState('');
    const [signingOut, setSigningOut] = useState(false);
    const [registering, setRegistering] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [notice, setNotice] = useState('');

    useEffect(() => {
        const request = new AbortController();
        api('/pharmacy-operations/pharmacies', { signal: request.signal })
            .then(({ data }) => { if (!request.signal.aborted) setPharmacies(data); })
            .catch((error) => { if (!request.signal.aborted) setAccessError(error.message); });
        return () => request.abort();
    }, []);

    useEffect(() => {
        function onNavigate() { setSection(currentSection()); }
        window.addEventListener('hashchange', onNavigate);
        return () => window.removeEventListener('hashchange', onNavigate);
    }, []);

    function openSection(next) {
        window.location.hash = next;
        setSection(next);
    }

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

    async function registerPharmacy(details) {
        const { data } = await api('/pharmacies', { method: 'POST', body: details });
        setPharmacies((current) => [...(current ?? []), data]);
        setSelection(data.id);
        openSection('overview');
        setAccessError('');
        setNotice('Pharmacy application submitted for approval.');
    }

    function pharmacySaved(updated) {
        setPharmacies((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
        setNotice('Pharmacy details and opening hours saved.');
    }

    const pharmacy = pharmacies?.find((entry) => entry.id === selection) ?? pharmacies?.[0];
    const inventoryOpen = ['inventory', 'low', 'expiring'].includes(section);
    const profileOpen = section === 'profile' && Boolean(pharmacy);
    const tab = inventoryOpen ? 'inventory' : section === 'pending' ? 'reservations' : section;
    return <TableFilterAccount.Provider value={user.id}>
        <div className="workspace">
            <Sidebar user={user} tab={tab} subtitle="Pharmacy owner" items={pharmacy ? ownerNavigation : []}
                showProfile={Boolean(pharmacy)} signingOut={signingOut} onLogout={logout} />
            <main className="content owner-workspace">
                <Notice error>{accessError || signOutError}</Notice>
                {profileOpen ? <ProfileSettings user={user} onUpdated={onUpdated} endpoint="/pharmacy-operations/profile" showSignInEmail /> : <>
                    <Notice>{notice}</Notice>
                    {user.platform_role === 'customer' && (pharmacies || accessError) && <div className="owner-registration">
                        <button className="button secondary" type="button" onClick={() => setRegistering(true)}>Register a pharmacy</button>
                    </div>}
                    {!pharmacy && !accessError && <Notice>Loading your pharmacies…</Notice>}
                    {pharmacy && <>
                        <section className="panel owner-pharmacy" aria-label="Selected pharmacy">
                            <Field label="Pharmacy"><select value={pharmacy.id} onChange={(event) => setSelection(Number(event.target.value))}>
                                {pharmacies.map((entry) => <option key={entry.id} value={entry.id}>{entry.name_en}</option>)}
                            </select></Field>
                            <p>{[pharmacy.city, pharmacy.governorate].filter(Boolean).filter((name, index, names) => names.indexOf(name) === index).join(' · ')}</p>
                            <Status status={pharmacy.status} />
                            <button className="button secondary owner-edit-pharmacy" type="button" onClick={() => {
                                setNotice('');
                                setEditingId(pharmacy.id);
                            }}>Edit pharmacy</button>
                        </section>
                        {section === 'overview' ? <OwnerOverview key={pharmacy.id} pharmacy={pharmacy} onOpen={openSection} />
                            : inventoryOpen ? <Inventory key={section} pharmacy={pharmacy} initialView={section === 'inventory' ? 'all' : section} />
                                : <Reservations key={section + ':' + pharmacy.id} pharmacyId={pharmacy.id}
                                    initialStatus={section === 'pending' ? 'pending' : ''} />}
                    </>}
                    {editingId && <OwnerPharmacyEditor pharmacyId={editingId} onClose={() => setEditingId(null)} onSaved={pharmacySaved} />}
                    {registering && <PharmacyForm registration onClose={() => setRegistering(false)} onSave={registerPharmacy} />}
                </>}
            </main>
        </div>
    </TableFilterAccount.Provider>;
}

function OwnerApp() {
    const [user, setUser] = useState(undefined);
    const [sessionExpired, setSessionExpired] = useState(false);

    useEffect(() => {
        const request = new AbortController();
        api('/auth/me', { signal: request.signal })
            .then(({ data }) => { if (!request.signal.aborted) setUser(data); })
            .catch(() => { if (!request.signal.aborted) setUser(null); });
        return () => request.abort();
    }, []);

    useEffect(() => {
        if (!user) return;
        function sessionEnded() {
            setSessionExpired(true);
            setUser(null);
        }
        window.addEventListener('mawjood:unauthenticated', sessionEnded);
        return () => window.removeEventListener('mawjood:unauthenticated', sessionEnded);
    }, [user]);

    if (user === undefined) return <main className="loading" role="status">Loading Mawjood…</main>;
    if (!user) return <OwnerLogin sessionExpired={sessionExpired} onLogin={(account) => {
        setSessionExpired(false);
        setUser(account);
    }} />;
    return <OwnerWorkspace key={user.id} user={user} onUpdated={setUser} onSignOut={() => setUser(null)} />;
}

createRoot(document.querySelector('#mawjood-owner')).render(<OwnerApp />);
