import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { signUp } from '../services/auth';
import { registerPharmacy } from '../services/pharmacies';
import { readReservationSelection, reservationSelectionUrl } from '../customer/reservationSelection';
import { AuthLayout } from './AuthLayout';
import { PharmacyForm } from './PharmacyForm';
import { Brand, Field, Icon, Notice } from './ui';
import { NewPasswordFields, useNewPassword } from './NewPasswordFields';
import './admin.css';
import '../owner/owner.css';

const signupQuery = new URLSearchParams(window.location.search);
const ownerSignup = signupQuery.get('from') === 'owner';
const pickupSelection = ownerSignup ? null : readReservationSelection(signupQuery);
const reservationUrl = pickupSelection ? reservationSelectionUrl(pickupSelection) : '/reserve';

function CustomerSignup() {
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [created, setCreated] = useState(false);
    const { user, login } = useAuth();
    const applying = ownerSignup && user?.platform_role === 'customer';
    const successHeading = useRef(null);
    const passwordSetup = useNewPassword();

    useEffect(() => {
        if (created) successHeading.current?.focus();
    }, [created]);

    async function submit(event) {
        event.preventDefault();
        if (busy || !passwordSetup.ready) return;

        const fields = new FormData(event.currentTarget);
        setError('');
        setBusy(true);
        try {
            const credentials = { email: fields.get('email'), password: passwordSetup.password };
            await signUp({ name: fields.get('name'), ...credentials, password_confirmation: passwordSetup.confirmation });
            setCreated(true);
            passwordSetup.reset();
            if (ownerSignup) await login(credentials);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    if (applying) return <main className="owner-application-page">
        <header className="owner-application-brand"><Brand subtitle="Pharmacy owner" /><a className="text-button" href="/owner">Owner portal</a></header>
        <header className="page-heading"><div><p className="owner-step">Step 2 of 2</p>
            <h1>Pharmacy application</h1><p>Enter your pharmacy details for admin review.</p></div></header>
        <PharmacyForm registration inline onClose={() => window.location.assign('/owner#pharmacies')} onSave={async (body) => {
            const { data } = await registerPharmacy(body);
            window.location.assign('/owner?pharmacy=' + data.id + '#pharmacies');
        }} />
    </main>;

    return <AuthLayout title={ownerSignup ? 'Apply to list your pharmacy.' : 'Find medicine near you.'}
        subtitle={ownerSignup ? 'Create an account to start your pharmacy application.' : 'Search for medicines and reserve them at a pharmacy.'} brandSubtitle={null}>
        {created ? <>
            <h2 ref={successHeading} tabIndex={-1}>{ownerSignup ? 'Account created' : 'Customer account created'}</h2>
            {ownerSignup && <><Notice error>{error}</Notice><p>Sign in to continue your pharmacy application.</p></>}
        </> : <>
            {ownerSignup && <p className="owner-step">Step 1 of 2</p>}
            <h2>{ownerSignup ? 'Register as a pharmacy owner' : 'Create a customer account'}</h2>
            <Notice error>{error}</Notice>
            <form onSubmit={submit}>
                <Field label="Full name"><input name="name" autoComplete="name" maxLength={150} required /></Field>
                <Field label="Email"><input type="email" name="email" autoComplete="email" maxLength={190} required /></Field>
                <NewPasswordFields setup={passwordSetup} />
                <button className="button primary" disabled={busy || !passwordSetup.ready}>{busy ? 'Creating account…' : ownerSignup ? 'Continue to pharmacy details' : 'Create account'}<Icon name="arrow" /></button>
            </form>
        </>}
        <a className="button secondary login-switch" href={ownerSignup ? '/owner' : '/signup?from=owner'}>
            {ownerSignup ? 'Sign in to the owner portal' : 'Register as a pharmacy owner'}
        </a>
        <a className="text-button" href={ownerSignup ? '/signup' : reservationUrl}>
            {ownerSignup ? 'Customer registration' : pickupSelection && created ? 'Sign in to continue reservation' : 'Reserve medicine'}
        </a>
        <a className="text-button" href="/">Back to home</a>
    </AuthLayout>;
}

createRoot(document.querySelector('#mawjood-signup')).render(<AuthProvider checkSession={ownerSignup}><CustomerSignup /></AuthProvider>);
