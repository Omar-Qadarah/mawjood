import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { getDirectoryRecord } from '../services/directory';
import { AuthHomeLink, AuthLayout, SignupSwitch } from './AuthLayout';
import { PasswordField } from './PasswordField';
import { Field, Icon, Modal, Notice } from './ui';
import { Sidebar, sections } from './Sidebar';
import { TableFilterAccount } from './useSavedTableFilters';
import './admin.css';

const Overview = lazy(() => import('./Overview'));
const InsuranceCompanies = lazy(() => import('./InsuranceCompanies'));
const ActivityLog = lazy(() => import('./ActivityLog').then(module => ({ default: module.ActivityLog })));
const Directory = lazy(() => import('./Directory').then(module => ({ default: module.Directory })));
const RecordDetails = lazy(() => import('./Directory').then(module => ({ default: module.RecordDetails })));
const Medicines = lazy(() => import('./Medicines').then(module => ({ default: module.Medicines })));
const MedicineDetails = lazy(() => import('./Medicines').then(module => ({ default: module.MedicineDetails })));
const Reservations = lazy(() => import('./Reservations').then(module => ({ default: module.Reservations })));
const ProfileSettings = lazy(() => import('./ProfileSettings').then(module => ({ default: module.ProfileSettings })));

const root = document.querySelector('#mawjood-admin');
const currentHash = () => location.hash.slice(1);

function Login() {
    const { login } = useAuth();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setError('');
        setBusy(true);
        try {
            const destination = await login({ email: form.get('email'), password: form.get('password'), remember: form.has('remember') });
            const portal = new URL(destination, window.location.origin);
            if (['/admin', '/owner'].includes(portal.pathname)) portal.hash = window.location.hash;
            window.location.replace(portal);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <AuthLayout title="Welcome to Mawjood." subtitle="Sign in to find medicine, manage your pharmacy, or administer the network." brandSubtitle={null}>
        <SignupSwitch />
        <div className="login-heading">
            <h2>Sign in</h2>
            <AuthHomeLink />
        </div>
        <Notice error>{error}</Notice>
        <form onSubmit={submit}>
            <Field label="Email"><input type="email" name="email" autoComplete="username" required /></Field>
            <PasswordField label="Password" name="password" autoComplete="current-password" required />
            <div className="login-options">
                <label className="checkbox"><input type="checkbox" name="remember" />Remember me</label>
                <a className="login-recovery-link" href={root.dataset.passwordRequestUrl}>Forgot admin password?</a>
            </div>
            <button className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<Icon name="arrow" /></button>
        </form>
    </AuthLayout>;
}

function App() {
    const { user, setUser, logout: endSession } = useAuth();
    const [route, setRoute] = useState(() => ({ hash: currentHash(), entry: 0 }));
    const [section, query] = route.hash.split('?');
    const tab = Object.hasOwn(sections, section) ? section : 'overview';
    const params = new URLSearchParams(query);
    const status = params.get('status') ?? '';
    const [message, setMessage] = useState(null);
    const [detail, setDetail] = useState(null);
    const [pharmacyRevision, setPharmacyRevision] = useState(0);

    useEffect(() => {
        const navigate = () => {
            const hash = currentHash();
            setRoute((previous) => ({ hash, entry: previous.entry + 1 }));
        };
        window.addEventListener('hashchange', navigate);
        return () => window.removeEventListener('hashchange', navigate);
    }, []);

    useEffect(() => {
        if (user !== undefined && user?.portal !== 'admin') window.location.replace(root.dataset.signInUrl);
    }, [user]);

    function clearRouteFilters() {
        if (!query) return;
        window.history.replaceState(window.history.state, '', '#' + tab);
        setRoute((previous) => ({ ...previous, hash: tab }));
    }

    async function openDetails(entity, id) {
        setMessage(null);
        try {
            setDetail({ entity, record: (await getDirectoryRecord(entity, id)).data });
        } catch (error) {
            setMessage({ error: true, text: error.message });
        }
    }

    function openQuickJumpRecord(entity, record) {
        if (entity === 'medicines') setDetail({ entity, record });
        else openDetails(entity, record.id);
    }

    function pharmacyApproved(application) {
        setDetail(current => current?.entity === 'pharmacies' && current.record.id === application.id ? null : current);
        setMessage({ text: application.name_en + ' is now active.' });
        setPharmacyRevision(revision => revision + 1);
    }

    async function logout() {
        try {
            await endSession();
            setDetail(null);
            setMessage({ text: 'You have been signed out.' });
        } catch (error) {
            setMessage({ error: true, text: error.message });
        }
    }

    if (user === undefined) return <main className="loading" role="status">Loading Mawjood…</main>;
    if (user?.portal !== 'admin') return null;

    let content;
    if (tab === 'overview') {
        content = <Overview onDetails={openDetails} refresh={pharmacyRevision} />;
    } else if (tab === 'medicines') {
        content = <Medicines />;
    } else if (tab === 'reservations') {
        const governorate = params.get('governorate') ?? '';
        const deadline = params.get('deadline') === 'upcoming' ? 'upcoming' : '';
        content = <Reservations onClearRoute={clearRouteFilters} key={route.entry}
            initialStatus={status} initialGovernorate={governorate} initialDeadline={deadline} />;
    } else if (tab === 'insurance') {
        content = <InsuranceCompanies />;
    } else if (tab === 'activity') {
        content = <ActivityLog />;
    } else if (tab === 'profile') {
        content = <ProfileSettings user={user} onUpdated={setUser} />;
    } else {
        const initialStatus = tab === 'pharmacies' ? status : '';
        const initialGovernorate = tab === 'pharmacies' ? params.get('governorate') ?? '' : '';
        content = <Directory onClearRoute={clearRouteFilters} key={route.entry} entity={tab}
            initialStatus={initialStatus} initialGovernorate={initialGovernorate}
            onChanged={() => setMessage(null)} onDetails={openDetails} refresh={tab === 'pharmacies' ? pharmacyRevision : 0} />;
    }

    return <TableFilterAccount.Provider key={user.id} value={user.id}><div className="workspace">
        <Sidebar user={user} tab={tab} onLogout={logout} onOpenRecord={openQuickJumpRecord} />
        <main className="content">
            <Notice error={message?.error}>{message?.text}</Notice>
            <Suspense fallback={<p className="empty" role="status">Loading section…</p>}>{content}</Suspense>
        </main>
        {detail && <Suspense fallback={<Modal title="Loading details" onClose={() => setDetail(null)} />}>
            {detail.entity === 'medicines'
                ? <MedicineDetails summary={detail.record} onClose={() => setDetail(null)} />
                : <RecordDetails {...detail} onClose={() => setDetail(null)} onApproved={pharmacyApproved} />}
        </Suspense>}
    </div></TableFilterAccount.Provider>;
}

const loginPage = root.dataset.loginPage === 'true';
createRoot(root).render(<AuthProvider checkSession={!loginPage}>{loginPage ? <Login /> : <App />}</AuthProvider>);
