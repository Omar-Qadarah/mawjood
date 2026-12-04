import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { getOwnedPharmacies, listOwnedPharmacies } from '../services/pharmacies';
import { listInventory } from '../services/inventory';
import { listReservations } from '../services/reservations';
import { AuthLayout } from '../admin/AuthLayout';
import { PasswordField } from '../admin/PasswordField';
import { TableFilterAccount } from '../admin/useSavedTableFilters';
import { Sidebar } from '../admin/Sidebar';
import { Field, Icon, Modal, Notice, Status } from '../admin/ui';
import '../admin/admin.css';
import './owner.css';

const OwnerOverview = lazy(() => import('./OwnerOverview').then(module => ({ default: module.OwnerOverview })));
const OwnerPharmacies = lazy(() => import('./OwnerPharmacies').then(module => ({ default: module.OwnerPharmacies })));
const OwnerPharmacyRecord = lazy(() => import('./OwnerPharmacyRecord').then(module => ({ default: module.OwnerPharmacyRecord })));
const Inventory = lazy(() => import('../admin/Inventory').then(module => ({ default: module.Inventory })));
const StockDetails = lazy(() => import('../admin/Inventory').then(module => ({ default: module.StockDetails })));
const InventoryListingForm = lazy(() => import('../admin/InventoryListingForm').then(module => ({ default: module.InventoryListingForm })));
const Reservations = lazy(() => import('../admin/Reservations').then(module => ({ default: module.Reservations })));
const ReservationDetails = lazy(() => import('../admin/ReservationDetails').then(module => ({ default: module.ReservationDetails })));
const ProfileSettings = lazy(() => import('../admin/ProfileSettings').then(module => ({ default: module.ProfileSettings })));

function OwnerLogin({ sessionExpired }) {
    const { login } = useAuth();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setError('');
        setBusy(true);
        try {
            await login({ email: form.get('email'), password: form.get('password'), remember: form.has('remember') });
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
        <a className="button secondary login-switch" href="/signup?from=owner">Register as a pharmacy owner</a>
    </AuthLayout>;
}

const ownerNavigation = [['dashboard', 'Dashboard'], ['reservations', 'Reservations'], ['inventory', 'Inventory'], ['pharmacies', 'My pharmacies']];
const ownerSections = ['dashboard', 'reservations', 'inventory', 'pending', 'deadline', 'awaiting-response', 'blocked', 'low', 'expiring', 'pharmacies', 'profile'];

function currentSection() {
    const section = window.location.hash.slice(1);
    return ownerSections.includes(section) ? section : 'dashboard';
}

function OwnerWorkspace({ user, onUpdated }) {
    const { logout: endSession } = useAuth();
    const [pharmacies, setPharmacies] = useState(null);
    const [selection, setSelection] = useState(() => Number(new URLSearchParams(window.location.search).get('pharmacy')) || null);
    const [section, setSection] = useState(currentSection);
    const [governorate, setGovernorate] = useState('');
    const [period, setPeriod] = useState('7');
    const [chart, setChart] = useState('profit');
    const [accessError, setAccessError] = useState('');
    const [signOutError, setSignOutError] = useState('');
    const [signingOut, setSigningOut] = useState(false);
    const [quickJumpRecord, setQuickJumpRecord] = useState(null);
    const [applying, setApplying] = useState(false);
    const [actionNotice, setActionNotice] = useState('');
    const [recordRevision, setRecordRevision] = useState(0);

    useEffect(() => {
        const request = new AbortController();
        getOwnedPharmacies(request.signal)
            .then(({ data }) => { if (!request.signal.aborted) setPharmacies(data); })
            .catch((error) => {
                if (request.signal.aborted) return;
                if (error.code === 'no_owned_pharmacies') setPharmacies([]);
                else setAccessError(error.message);
            });
        return () => request.abort();
    }, []);

    useEffect(() => {
        function onNavigate() {
            const next = currentSection();
            setSection(next);
            if (next !== 'pharmacies') setApplying(false);
        }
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
            await endSession();
        } catch (error) {
            setSignOutError(error.message);
            setSigningOut(false);
        }
    }

    const choosePharmacy = useCallback((site) => {
        setSelection(site.id);
        const url = new URL(window.location.href);
        url.searchParams.set('pharmacy', site.id);
        window.history.replaceState(null, '', url);
    }, []);

    const selectGovernorate = useCallback((name) => {
        setGovernorate(name);
        if (!name) return;
        const sites = (pharmacies ?? []).filter((site) => site.governorate === name);
        if (sites.length === 1) choosePharmacy(sites[0]);
    }, [pharmacies, choosePharmacy]);

    function selectPharmacy(event) {
        const site = pharmacies.find((entry) => entry.id === Number(event.target.value));
        choosePharmacy(site);
        setGovernorate(site.governorate ?? '');
    }

    function openAttentionAlert(view, siteId) {
        const site = pharmacies.find(entry => entry.id === siteId);
        if (!site) return;
        choosePharmacy(site);
        setGovernorate(site.governorate ?? '');
        openSection(view);
    }

    function pharmacySaved(updated) {
        setPharmacies((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
    }

    const pharmacy = pharmacies?.find((entry) => entry.id === selection) ?? pharmacies?.[0];
    const pharmacyId = pharmacy?.id;

    const searchRecords = useCallback(async (term, signal) => {
        if (!pharmacyId) return [];
        const query = new URLSearchParams({ search: term, per_page: '5' });
        const scopedQuery = new URLSearchParams(query);
        scopedQuery.set('pharmacy_id', pharmacyId);
        const directories = [
            [() => listOwnedPharmacies(query, signal), 'pharmacies', 'Pharmacy', record => [record.name_en, record.name_ar || record.city]],
            [() => listInventory(true, scopedQuery, signal), 'inventory', 'Medicine', record => [record.medicine.name_en, record.medicine.strength_text]],
            [() => listReservations(true, scopedQuery, signal), 'reservations', 'Reservation', record => [record.code, record.pharmacy.name_en]],
        ];

        return Promise.allSettled(directories.map(async ([load, icon, category, describe]) => {
            const { data } = await load();
            return data.map(record => {
                const [label, context] = describe(record);
                return { label, context, category, icon, record };
            });
        }));
    }, [pharmacyId]);

    function closeQuickJumpRecord() { setQuickJumpRecord(null); }
    function refreshRecords() { setRecordRevision(current => current + 1); }

    const suggestions = [{
        id: 'register-pharmacy',
        label: 'Register a pharmacy',
        keywords: 'new application add pharmacy',
        icon: 'pharmacies',
        onSelect: () => {
            openSection('pharmacies');
            setApplying(true);
        },
    }];
    if (pharmacy) {
        suggestions.push({
            id: 'add-stock-listing',
            label: 'Add stock listing',
            keywords: 'inventory medicine package',
            icon: 'inventory',
            onSelect: () => {
                setActionNotice('');
                setQuickJumpRecord({ entity: 'new-listing', record: pharmacy });
            },
        }, {
            id: 'profile-settings',
            label: 'Profile settings',
            keywords: 'account password avatar',
            icon: 'profile',
            onSelect: () => openSection('profile'),
        });
    }

    const inventoryOpen = ['inventory', 'low', 'expiring'].includes(section);
    const profileOpen = section === 'profile' && Boolean(pharmacy);
    const tab = inventoryOpen ? 'inventory' : ['pending', 'deadline', 'awaiting-response', 'blocked'].includes(section) ? 'reservations' : section;
    return <TableFilterAccount.Provider value={user.id}>
        <div className="workspace">
            <Sidebar user={user} tab={tab} subtitle="Pharmacy owner" items={pharmacy ? ownerNavigation : Array.isArray(pharmacies) ? [['pharmacies', 'My pharmacies']] : []}
                showProfile={Boolean(pharmacy)} signingOut={signingOut} onLogout={logout}
                onOpenRecord={Array.isArray(pharmacies) ? (entity, record) => setQuickJumpRecord({ entity, record }) : undefined}
                quickJump={{ sections: null, searchRecords, suggestions, searchLabel: 'Find an action, pharmacy, medicine listing, or reservation' }} />
            <main className="content owner-workspace">
                <Notice error>{accessError || signOutError}</Notice>
                <Notice>{actionNotice}</Notice>
                <Suspense fallback={<p className="empty" role="status">Loading section…</p>}>
                    {profileOpen ? <ProfileSettings user={user} onUpdated={onUpdated} ownerView showSignInEmail />
                        : section === 'pharmacies' && pharmacies ? <OwnerPharmacies pharmacies={pharmacies} selectedPharmacy={pharmacy}
                            applying={applying} onApply={setApplying} onSaved={pharmacySaved} onRegistered={(site) => {
                                setPharmacies(current => [...current, site]);
                                choosePharmacy(site);
                            }} /> : <>
                        {section === 'dashboard' && pharmacy && <header className="page-heading owner-page-heading">
                            <div><h1 id="owner-dashboard-heading">Dashboard</h1><p>Reservations and inventory for your selected pharmacy.</p></div>
                        </header>}
                        {!pharmacies && !accessError && <Notice>Loading your pharmacies…</Notice>}
                        {pharmacies?.length === 0 && <section className="panel owner-empty">
                            <span className="stat-icon"><Icon name="pharmacies" /></span>
                            <h1>No pharmacies yet</h1>
                            <a className="button primary" href="#pharmacies">My pharmacies</a>
                        </section>}
                        {pharmacy && <>
                            <section className="panel owner-pharmacy" aria-label="Selected pharmacy">
                                <Field label="Your pharmacies"><select value={pharmacy.id} onChange={selectPharmacy}>
                                    {pharmacies.map((entry) => <option key={entry.id} value={entry.id}>{entry.name_en}</option>)}
                                </select></Field>
                                <div className="owner-pharmacy-meta">
                                    <span><Icon name="location" size={16} />{[...new Set([pharmacy.city, pharmacy.governorate].filter(Boolean))].join(' · ')}</span>
                                    <Status status={pharmacy.status} />
                                </div>
                            </section>
                            {section === 'dashboard' ? <OwnerOverview key={recordRevision} pharmacy={pharmacy} onOpen={openSection} onOpenAlert={openAttentionAlert}
                                period={period} onPeriodChange={setPeriod} chart={chart} onChartChange={setChart}
                                mapProps={{ sites: pharmacies, selected: governorate, onSelect: selectGovernorate,
                                    selectedSiteId: pharmacy.id, onSelectSite: choosePharmacy }} />
                                : inventoryOpen ? <Inventory key={pharmacy.id + ':' + recordRevision} pharmacy={pharmacy} view={section === 'inventory' ? 'all' : section}
                                    onViewChange={(next) => openSection(next === 'all' ? 'inventory' : next)} />
                                    : <Reservations key={section + ':' + pharmacy.id + ':' + recordRevision} pharmacyId={pharmacy.id}
                                        initialStatus={section === 'pending' ? 'pending' : ''} initialIssue={section === 'blocked' ? 'blocked_stock' : ''}
                                        initialDeadline={section === 'awaiting-response' ? 'awaiting_response' : section === 'deadline' ? 'upcoming' : ''} onClearRoute={() => openSection('reservations')} />}
                        </>}
                    </>}
                </Suspense>
            </main>
            <Suspense fallback={<Modal title="Loading details" onClose={closeQuickJumpRecord} />}>
                {quickJumpRecord?.entity === 'pharmacies' && <OwnerPharmacyRecord pharmacyId={quickJumpRecord.record.id} onClose={closeQuickJumpRecord} />}
                {quickJumpRecord?.entity === 'new-listing' && <InventoryListingForm fixedPharmacy={quickJumpRecord.record}
                    onClose={closeQuickJumpRecord} onSaved={(message) => {
                        closeQuickJumpRecord();
                        setActionNotice(message);
                        refreshRecords();
                    }} />}
                {quickJumpRecord?.entity === 'inventory' && <StockDetails item={quickJumpRecord.record}
                    ownerView onClose={closeQuickJumpRecord} onChanged={refreshRecords} />}
                {quickJumpRecord?.entity === 'reservations' && <ReservationDetails reservation={quickJumpRecord.record}
                    ownerView onClose={closeQuickJumpRecord} onUpdated={refreshRecords} />}
            </Suspense>
        </div>
    </TableFilterAccount.Provider>;
}

function OwnerApp() {
    const { user, sessionExpired, setUser } = useAuth();

    if (user === undefined) return <main className="loading" role="status">Loading Mawjood…</main>;
    if (!user) return <OwnerLogin sessionExpired={sessionExpired} />;
    return <OwnerWorkspace key={user.id} user={user} onUpdated={setUser} />;
}

createRoot(document.querySelector('#mawjood-owner')).render(<AuthProvider><OwnerApp /></AuthProvider>);
