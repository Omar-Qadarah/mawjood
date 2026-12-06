import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { signUp } from '../services/auth';
import { registerPharmacy } from '../services/pharmacies';
import { readReservationSelection, reservationSelectionUrl } from '../customer/reservationSelection';
import { AuthHomeLink, AuthLayout, SignupSwitch } from './AuthLayout';
import { PharmacyForm, pharmacyNamePatterns } from './PharmacyForm';
import { Field, Icon, Notice } from './ui';
import { NewPasswordFields, useNewPassword } from './NewPasswordFields';
import './admin.css';
import '../owner/owner.css';

const signupQuery = new URLSearchParams(window.location.search);
const ownerSignup = signupQuery.get('from') === 'owner';
const ownerSignInUrl = '/login?' + new URLSearchParams({ from: 'owner', lang: signupQuery.get('lang') === 'ar' ? 'ar' : 'en' });
const selectedPickup = readReservationSelection(signupQuery);
const selectionQuery = selectedPickup ? new URLSearchParams(selectedPickup).toString() : '';
const pickupSelection = ownerSignup ? null : selectedPickup;
const reservationUrl = pickupSelection ? reservationSelectionUrl(pickupSelection) : '/reserve';

function CustomerSignup() {
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [created, setCreated] = useState(false);
    const [accountStep, setAccountStep] = useState(false);
    const { user, login, logout } = useAuth();
    const applying = ownerSignup && ['customer', 'owner'].includes(user?.portal);
    const successHeading = useRef(null);
    const passwordSetup = useNewPassword();
    const ownerHeading = useRef(null);

    useEffect(() => {
        if (created) successHeading.current?.focus();
    }, [created]);

    useEffect(() => {
        if (applying) ownerHeading.current?.focus();
    }, [applying, accountStep]);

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

    async function switchAccount() {
        setError('');
        setBusy(true);
        try {
            await logout();
            window.location.assign(ownerSignInUrl);
        } catch (exception) {
            setError(exception.message);
            setBusy(false);
        }
    }

    if (applying) return <AuthLayout className="owner-application-page" title="Apply to list your pharmacy."
        brandSubtitle="Pharmacy owner" subtitle="Add your pharmacy’s location and opening hours for review.">
        <header className="owner-application-heading">
            <p className="owner-step">Step {accountStep ? 1 : 2} of 2</p>
            <div className="login-heading">
                <h2 ref={ownerHeading} tabIndex={-1}>{accountStep ? 'Owner account' : 'Pharmacy application'}</h2><AuthHomeLink />
            </div>
            <div className="owner-application-actions">
                {!accountStep && <button className="button secondary" type="button" disabled={busy} onClick={() => setAccountStep(true)}>Back to step 1</button>}
                <button className="button secondary" type="button" disabled={busy} onClick={switchAccount}>Sign in with another account</button>
                {user.portal === 'owner' && <a className="text-button" href="/owner">Owner portal</a>}
            </div>
        </header>
        <Notice error>{error}</Notice>
        {accountStep && <div className="panel owner-application-form owner-account-review">
            <Field label="Full name"><input value={user.name} readOnly /></Field>
            <Field label="Email"><input type="email" value={user.email} readOnly /></Field>
            <button className="button primary" type="button" disabled={busy} onClick={() => setAccountStep(false)}>Continue</button>
        </div>}
        <div hidden={accountStep}>
            <PharmacyForm registration inline initialFields={{
                email: user.email,
                name_ar: pharmacyNamePatterns.name_ar.test(user.name) ? user.name : '',
                name_en: pharmacyNamePatterns.name_en.test(user.name) ? user.name : '',
            }} onClose={() => window.location.assign(user.portal === 'owner' ? '/owner#pharmacies' : '/')} onSave={async (body) => {
                const { data } = await registerPharmacy(body);
                window.location.assign('/owner?pharmacy=' + data.id + '#pharmacies');
            }} />
        </div>
    </AuthLayout>;

    return <AuthLayout title={ownerSignup ? 'Apply to list your pharmacy.' : 'Find medicine near you.'}
        subtitle={ownerSignup ? 'Create an account to start your pharmacy application.' : 'Search for medicines and reserve them at a pharmacy.'} brandSubtitle={null}>
        {ownerSignup && !created && <p className="owner-step">Step 1 of 2</p>}
        <div className="login-heading">
            <h2 ref={created ? successHeading : undefined} tabIndex={created ? -1 : undefined}>
                {created ? (ownerSignup ? 'Account created' : 'Customer account created')
                    : (ownerSignup ? 'Register as a pharmacy owner' : 'Create a customer account')}
            </h2>
            <AuthHomeLink />
        </div>
        <SignupSwitch selected={ownerSignup ? 'owner' : 'customer'} selectionQuery={selectionQuery} />
        {created ? ownerSignup && <><Notice error>{error}</Notice><p>Sign in to continue your pharmacy application.</p></> : <>
            <Notice error>{error}</Notice>
            <form onSubmit={submit}>
                <Field label="Full name"><input name="name" autoComplete="name" maxLength={150} required /></Field>
                <Field label="Email"><input type="email" name="email" autoComplete="email" maxLength={190} required /></Field>
                <div className="signup-password-fields" data-ready={passwordSetup.ready}>
                    <NewPasswordFields setup={passwordSetup} />
                </div>
                <button className="button primary" type="submit" disabled={busy || !passwordSetup.ready}>
                    {busy ? 'Creating account…' : ownerSignup ? 'Continue' : 'Create account'}<Icon name="arrow" />
                </button>
            </form>
        </>}
        <a className="button secondary login-switch" href={ownerSignup ? ownerSignInUrl : pickupSelection ? reservationUrl : '/login'}>
            Sign in
        </a>
    </AuthLayout>;
}

createRoot(document.querySelector('#mawjood-signup')).render(<AuthProvider checkSession={ownerSignup}><CustomerSignup /></AuthProvider>);
