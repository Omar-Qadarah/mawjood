import Toast from '../Toast.jsx';
import Skeleton from '../Skeleton.jsx';
import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { requestAdminPasswordReset, requestPasswordReset, resetAdminPassword, resetPassword, signIn, signInAdmin, signUp } from '../../services/auth.js';
import { useNewPassword } from '../../admin/NewPasswordFields.jsx';
import AuthPasswordField from './AuthPasswordField.jsx';
import './auth.css';

const PharmacyApplication = lazy(() => import('./PharmacyApplication.jsx'));
const passwordCopy = [
    '٨ أحرف على الأقل', 'حرف كبير واحد على الأقل', 'حرف صغير واحد على الأقل', 'رقم واحد على الأقل', 'رمز واحد على الأقل',
];
const allowedModes = ['login', 'register', 'recover', 'reset'];

export default function AuthPage({ mode: requestedMode, language, theme, sessionRole, admin = false }) {
    const query = new URLSearchParams(window.location.search);
    const resetLink = new URLSearchParams(window.location.hash.slice(1));
    const mode = allowedModes.includes(requestedMode) ? requestedMode : 'login';
    const [role, setRole] = useState(query.get('from') === 'owner' ? 'owner' : 'customer');
    const googleLink = !admin && mode === 'login' && query.get('google') === 'link' ? window.mawjood.settings.googleLink : null;
    const [email, setEmail] = useState(() => mode === 'reset' ? resetLink.get('email') || '' : googleLink?.email || '');
    const [busy, setBusy] = useState(false);
    const [checkFocus, setCheckFocus] = useState(false);
    const [signupNeedsLogin, setSignupNeedsLogin] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const setup = useNewPassword();
    const checksId = useId();
    const t = (ar, en) => language === 'ar' ? ar : en;
    const register = mode === 'register';
    const recover = mode === 'recover';
    const reset = mode === 'reset';
    const loginPath = admin ? '/admin/login' : '/login';
    const recoverPath = admin ? '/admin/forgot-password' : '/forgot-password';
    const login = mode === 'login';
    const applying = register && query.get('from') === 'owner' && ['customer', 'owner'].includes(sessionRole);
    const confirmsPassword = register || reset;
    const invalidLink = reset && (!resetLink.get('token') || !email);
    const title = {
        login: t('تسجيل الدخول', 'Sign in'),
        register: t('إنشاء حساب', 'Create account'),
        recover: t('استعادة كلمة المرور', 'Reset your password'),
        reset: t('تعيين كلمة مرور جديدة', 'Set a new password'),
    }[mode];

    function link(path, owner = false) {
        const params = new URLSearchParams({ lang: language });
        if (owner) params.set('from', 'owner');
        return path + '?' + params;
    }

    function enterPortal(target) {
        const redirect = new URL(target, window.location.origin);
        redirect.searchParams.set('lang', language);
        window.location.replace(redirect.pathname + redirect.search + redirect.hash);
    }

    function firstInvalidField(form, name, credentials) {
        if (register && !name) return ['nameRequired', 'name'];
        if (!credentials.email) return ['emailRequired', 'email'];
        if (form.elements.email.validity.typeMismatch) return ['emailFormat', 'email'];
        if (!recover && !credentials.password) return ['passwordRequired', 'password'];
        if (confirmsPassword) {
            const tooLong = new TextEncoder().encode(setup.password).length > 72;
            if (tooLong || setup.requirements.some(([, met]) => !met)) return ['password', 'password'];
            if (!setup.matches) return ['passwordMismatch', 'password_confirmation'];
        }
        return null;
    }

    useEffect(() => {
        document.title = (language === 'ar' ? 'موجود · ' : 'Mawjood · ') + (admin && login ? t('دخول الإدارة', 'Admin sign in') : title);
    }, [admin, language, login, title]);

    useEffect(() => {
        if (!login) return;
        // Laravel resolves the destination from the current session, including intended URLs.
        function refreshSession(event) {
            if (event.persisted || event.key === 'mawjood.session.signed-in') window.location.reload();
        }
        window.addEventListener('storage', refreshSession);
        window.addEventListener('pageshow', refreshSession);
        return () => {
            window.removeEventListener('storage', refreshSession);
            window.removeEventListener('pageshow', refreshSession);
        };
    }, [login]);

    async function submit(event) {
        event.preventDefault();
        if (busy || signupNeedsLogin || invalidLink) return;
        setAttempt(number => number + 1);
        setNotice('');
        setError('');
        const form = event.currentTarget;
        const fields = new FormData(form);
        const name = fields.get('name')?.trim();
        const credentials = { email: email.trim(), password: fields.get('password') };
        if (googleLink) credentials.google_link = googleLink.token;
        const invalidField = firstInvalidField(form, name, credentials);
        if (invalidField) {
            const [reason, input] = invalidField;
            setError(reason);
            form.elements.namedItem(input).focus();
            return;
        }
        setBusy(true);
        let created = false;
        try {
            if (recover) {
                await (admin ? requestAdminPasswordReset : requestPasswordReset)(credentials.email);
                setNotice('emailSent');
            } else if (reset) {
                await (admin ? resetAdminPassword : resetPassword)({
                    ...credentials, token: resetLink.get('token'), password_confirmation: setup.confirmation,
                });
                window.location.replace(link(loginPath) + '&reset=1');
            } else if (register) {
                await signUp({ name, ...credentials, password_confirmation: setup.confirmation, locale: language });
                created = true;
                const { redirect_url: target } = await signIn(credentials);
                if (role === 'owner') window.location.assign(link('/signup', true));
                else enterPortal(target);
            } else {
                const { redirect_url: target } = await (admin ? signInAdmin : signIn)({ ...credentials, remember: fields.has('remember') });
                enterPortal(target);
            }
        } catch (failure) {
            if (created) {
                setSignupNeedsLogin(true);
                setup.reset();
                setError('created');
            } else if (failure.status === 429) setError('rateLimited');
            else if (reset && failure.validationErrors?.token) setError('invalidLink');
            else if (failure.validationErrors?.google_link) setError('linkExpired');
            else if (register && failure.validationErrors?.email) setError('email');
            else if (failure.validationErrors?.email && !login) setError('emailFormat');
            else if (failure.validationErrors?.password && confirmsPassword) setError('password');
            else if (register && failure.validationErrors?.name) setError('nameRequired');
            else if (login && failure.validationErrors?.email) setError('credentials');
            else setError('generic');
        } finally {
            setBusy(false);
        }
    }

    const message = {
        nameRequired: t('أدخل الاسم للمتابعة.', 'Enter your name to continue.'),
        emailRequired: t('أدخل بريدك الإلكتروني.', 'Enter your email address.'),
        emailFormat: t('أدخل عنوان بريد إلكتروني صالحًا.', 'Enter a valid email address.'),
        passwordRequired: t('أدخل كلمة المرور.', 'Enter your password.'),
        passwordMismatch: t('كلمتا المرور غير متطابقتين.', 'The passwords do not match.'),
        password: t('تحقّق من شروط كلمة المرور. الحد الأقصى ٧٢ بايت.', 'Check the password requirements. The limit is 72 bytes.'),
        invalidLink: t('رابط الاستعادة غير صالح أو انتهت صلاحيته.', 'The reset link is invalid or expired.'),
        email: t('تحقّق من بريدك الإلكتروني أو سجّل الدخول إذا لديك حساب.', 'Check your email address or sign in if you already have an account.'),
        linkExpired: t('انتهت مهلة الربط. ابدأ من زر Google مجددًا.', 'Link expired. Start again with Google.'),
        credentials: t('تحقّق من البريد الإلكتروني وكلمة المرور.', 'Check your email and password.'),
        rateLimited: t('محاولات كثيرة. حاول مرة أخرى بعد قليل.', 'Too many attempts. Try again shortly.'),
        generic: t('تعذّر إكمال الطلب. حاول مرة أخرى.', 'Could not complete the request. Try again.'),
        created: t('أُنشئ حسابك. سجّل الدخول للمتابعة.', 'Your account was created. Sign in to continue.'),
    }[invalidLink ? 'invalidLink' : error];

    return applying ? <Suspense fallback={<Skeleton variant="detail" label={t('جارٍ التحميل…', 'Loading…')} />}>
            <PharmacyApplication language={language} theme={theme} />
        </Suspense> : <main className="account-panel">
            <aside className="account-banner">
                <div>
                    <h2>{t('أهلًا بك في موجود.', 'Welcome to Mawjood.')}</h2>
                    <p>{admin
                            ? t('سجّل الدخول للوصول إلى لوحة الإدارة.', 'Sign in to access the admin dashboard.')
                            : t('سجّل الدخول للعثور على الدواء أو إدارة صيدليتك.', 'Sign in to find medicine or manage your pharmacy.')}</p>
                </div>
            </aside>
            <section className="account-content" aria-labelledby="account-heading">
                <h1 id="account-heading">{admin && login ? t('دخول الإدارة', 'Admin sign in') : title}</h1>
                {recover && <p className="account-note">{admin
                    ? t('أدخل بريد حساب الإدارة لإرسال رابط الاستعادة.', 'Enter your administrator account email to request a reset link.')
                    : t('أدخل بريد حسابك لإرسال رابط الاستعادة.', 'Enter your account email to request a reset link.')}</p>}
                {notice === 'emailSent' && <Toast>{t('إذا كان البريد مرتبطًا بحساب مؤهّل، فسيصلك رابط الاستعادة.', 'If the email is linked to an eligible account, you’ll receive a reset link.')}</Toast>}
                {login && query.get('reset') === '1' && <Toast>{t('تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.', 'Your password was reset. You can sign in now.')}</Toast>}
                {googleLink && <p role="status">{t('عندك حساب بهذا البريد. أدخل كلمة مروره مرة واحدة لربطه بحساب Google وتسجيل الدخول.', 'Enter your existing password once to link this account to Google and sign in.')}</p>}
                {login && !admin && !googleLink && query.has('google') && <Toast error>
                    {query.get('google') === 'existing'
                        ? t('البريد مرتبط بحساب موجود. سجّل الدخول بكلمة المرور.', 'This email already has an account. Sign in with your password.')
                        : query.get('google') === 'cancelled'
                            ? t('أُلغِي تسجيل الدخول بجوجل.', 'Google sign-in was cancelled.')
                            : t('تعذّر تسجيل الدخول بجوجل. حاول مجددًا.', 'Google sign-in failed. Please try again.')}
                </Toast>}
                {message && <Toast error key={attempt}>{message}</Toast>}
                {signupNeedsLogin ? <a className="account-link" href={link('/login', role === 'owner')}>{t('تسجيل الدخول', 'Sign in')}</a> :
                    (invalidLink || error === 'invalidLink') ? <a className="account-link" href={link(recoverPath)}>{t('اطلب رابطًا جديدًا', 'Request a new link')}</a> :
                    <form className="account-form" onSubmit={submit} noValidate>
                        {register && <>
                            <div className="account-role" data-role={role} role="group" aria-label={t('نوع الحساب', 'Account type')}>
                                <button type="button" aria-pressed={role === 'customer'} onClick={() => setRole('customer')}>{t('مستخدم', 'Customer')}</button>
                                <button type="button" aria-pressed={role === 'owner'} onClick={() => setRole('owner')}>{t('مالك صيدلية', 'Pharmacy owner')}</button>
                            </div>
                            <label>{role === 'owner' ? t('اسم المالك', 'Owner name') : t('الاسم الكامل', 'Full name')}
                                <input name="name" autoComplete="name" maxLength={150} required />
                            </label>
                        </>}
                        <label>{t('البريد الإلكتروني', 'Email address')}
                            <input id={login ? 'login-email' : undefined} name="email" type="email" dir="ltr" autoComplete="username" maxLength={190}
                                value={email} onChange={event => setEmail(event.target.value)} readOnly={reset || Boolean(googleLink)} required />
                        </label>
                        {!recover && <div className="account-passwords" onFocus={() => setCheckFocus(true)}
                            onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setCheckFocus(false); }}>
                            <AuthPasswordField language={language} id="account-password" name="password"
                                label={reset ? t('كلمة المرور الجديدة', 'New password') : t('كلمة المرور', 'Password')}
                                autoComplete={confirmsPassword ? 'new-password' : 'current-password'}
                                aria-describedby={confirmsPassword && checkFocus ? checksId : undefined}
                                {...(confirmsPassword ? { value: setup.password, onChange: event => setup.setPassword(event.target.value) } : {})} />
                            {confirmsPassword && <AuthPasswordField language={language} id="account-confirm" name="password_confirmation"
                                label={t('تأكيد كلمة المرور', 'Confirm password')} autoComplete="new-password"
                                aria-describedby={checkFocus ? checksId : undefined}
                                value={setup.confirmation} onChange={event => setup.setConfirmation(event.target.value)} />}
                            {confirmsPassword && checkFocus && <ul className="account-checks" id={checksId}>
                                {setup.requirements.map(([label, met], index) => <li key={label} data-met={met}>
                                    <span aria-hidden="true">{met ? '✓' : '○'}</span> {t(passwordCopy[index], label)}
                                </li>)}
                                <li data-met={setup.matches}><span aria-hidden="true">{setup.matches ? '✓' : '○'}</span> {t('تطابق كلمتي المرور', 'Passwords match')}</li>
                            </ul>}
                        </div>}
                        {login && <div className="account-options">
                            <label><input type="checkbox" name="remember" /> {t('تذكّرني', 'Remember me')}</label>
                            <a className="account-link" href={link(recoverPath)}>{t('نسيت كلمة المرور؟', 'Forgot password?')}</a>
                        </div>}
                        <button type="submit" className="account-primary" aria-busy={busy} data-error={Boolean(error)} disabled={busy} onMouseDown={event => {
                            if (confirmsPassword && checkFocus) event.preventDefault();
                        }}>{busy ? t('جارٍ التنفيذ…', 'Please wait…')
                            : googleLink ? t('ربط Google وتسجيل الدخول', 'Link Google and sign in')
                            : recover ? t('إرسال رابط الاستعادة', 'Send reset link')
                                : reset ? t('حفظ كلمة المرور الجديدة', 'Save new password') : title}</button>
                        {googleLink && <a className="account-link" href={link('/login')}>{t('الدخول بدون ربط', 'Sign in without linking')}</a>}
                        {!googleLink && !admin && (login || register) && window.mawjood.settings.googleLogin && <>
                            <div className="account-google-divider">{t('أو', 'or')}</div>
                            <button className="account-google" type="button" disabled={busy}
                                onClick={() => window.location.assign(link('/auth/google', role === 'owner'))}>
                                <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
                                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"/>
                                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.05-3.72 1.05-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84A11 11 0 0 0 12 23Z"/>
                                    <path fill="#FBBC05" d="M5.84 14.1a6.61 6.61 0 0 1 0-4.2V7.06H2.16a11 11 0 0 0 0 9.88Z"/>
                                    <path fill="#EA4335" d="M12 5.37c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.84 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"/>
                                </svg>
                                {t('المتابعة باستخدام Google', 'Continue with Google')}
                            </button>
                        </>}
                    </form>}
                {login && !admin && <p className="account-switch">{t('ليس لديك حساب؟', 'New to Mawjood?')} <a className="account-link"
                    href={link('/signup', query.get('from') === 'owner')}>{t('إنشاء حساب', 'Create account')}</a></p>}
                {!login && !signupNeedsLogin && <p className="account-switch"><a className="account-link" href={link(loginPath)}>
                    {t('العودة إلى تسجيل الدخول', 'Back to sign in')}</a></p>}
            </section>
        </main>;
}
