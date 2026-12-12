import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { requestAdminPasswordReset, requestPasswordReset, resetAdminPassword, resetPassword, signIn, signUp } from '../../../resources/js/services/auth.js';
import { useNewPassword } from '../../../resources/js/admin/NewPasswordFields.jsx';
import usePortalPreferences from '../../hooks/usePortalPreferences.js';
import AuthHeader from './AuthHeader.jsx';
import AuthPasswordField from './AuthPasswordField.jsx';
import './auth.css';

const PharmacyApplication = lazy(() => import('./PharmacyApplication.jsx'));
const CustomerHome = lazy(() => import('./CustomerHome.jsx'));
const passwordCopy = [
    '٨ أحرف على الأقل', 'حرف كبير واحد على الأقل', 'حرف صغير واحد على الأقل', 'رقم واحد على الأقل', 'رمز واحد على الأقل',
];
const allowedModes = ['home', 'login', 'register', 'recover', 'reset'];
const query = new URLSearchParams(window.location.search);
const resetLink = new URLSearchParams(window.location.hash.slice(1));

export default function AuthPage({ mode: requestedMode, language: initialLanguage, sessionRole }) {
    const mode = allowedModes.includes(requestedMode) ? requestedMode : 'login';
    const { language, setLanguage, theme, setTheme } = usePortalPreferences({
        defaultLanguage: initialLanguage === 'ar' ? 'ar' : 'en',
        defaultTheme: 'light',
        legacyThemeKey: 'mawjood.auth.theme',
    });
    const [role, setRole] = useState(query.get('from') === 'owner' ? 'owner' : 'customer');
    const [email, setEmail] = useState(() => mode === 'reset' ? resetLink.get('email') || '' : '');
    const [busy, setBusy] = useState(false);
    const [checkFocus, setCheckFocus] = useState(false);
    const [signupNeedsLogin, setSignupNeedsLogin] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const setup = useNewPassword();
    const checksId = useId();
    const t = (ar, en) => language === 'ar' ? ar : en;
    const register = mode === 'register';
    const recover = mode === 'recover';
    const reset = mode === 'reset';
    const adminRecovery = window.location.pathname.startsWith('/admin/') || (reset && query.get('flow') !== 'customer');
    const recoverPath = adminRecovery ? '/admin/forgot-password' : '/forgot-password';
    const home = mode === 'home';
    const login = mode === 'login';
    const applying = register && query.get('from') === 'owner' && ['customer', 'owner'].includes(sessionRole);
    const confirmsPassword = register || reset;
    const invalidLink = reset && (!resetLink.get('token') || !email);
    const title = {
        home: t('الصفحة الرئيسية', 'Home'),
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
        window.location.assign(redirect.pathname + redirect.search + redirect.hash);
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
        document.title = 'موجود · ' + title;
    }, [title]);

    async function submit(event) {
        event.preventDefault();
        if (busy || signupNeedsLogin || invalidLink) return;
        setNotice('');
        setError('');
        const form = event.currentTarget;
        const fields = new FormData(form);
        const name = fields.get('name')?.trim();
        const credentials = { email: email.trim(), password: fields.get('password') };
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
                await (adminRecovery ? requestAdminPasswordReset : requestPasswordReset)(credentials.email);
                setNotice('emailSent');
            } else if (reset) {
                await (adminRecovery ? resetAdminPassword : resetPassword)({
                    ...credentials, token: resetLink.get('token'), password_confirmation: setup.confirmation,
                });
                window.location.replace(link('/login') + '&reset=1');
            } else if (register) {
                await signUp({ name, ...credentials, password_confirmation: setup.confirmation, locale: language });
                created = true;
                const { redirect_url: target } = await signIn(credentials);
                if (role === 'owner') window.location.assign(link('/signup', true));
                else enterPortal(target);
            } else {
                const { redirect_url: target } = await signIn({ ...credentials, remember: fields.has('remember') });
                enterPortal(target);
            }
        } catch (failure) {
            if (created) {
                setSignupNeedsLogin(true);
                setup.reset();
                setError('created');
            } else if (failure.status === 429) setError('rateLimited');
            else if (reset && failure.validationErrors?.token) setError('invalidLink');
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
        credentials: t('تحقّق من البريد الإلكتروني وكلمة المرور.', 'Check your email and password.'),
        rateLimited: t('محاولات كثيرة. حاول مرة أخرى بعد قليل.', 'Too many attempts. Try again shortly.'),
        generic: t('تعذّر إكمال الطلب. حاول مرة أخرى.', 'Could not complete the request. Try again.'),
        created: t('أُنشئ حسابك. سجّل الدخول للمتابعة.', 'Your account was created. Sign in to continue.'),
    }[invalidLink ? 'invalidLink' : error];

    if (home) return <Suspense fallback={<p role="status">{t('جارٍ التحميل…', 'Loading…')}</p>}>
        <CustomerHome language={language} sessionRole={sessionRole} theme={theme}
            onLanguage={setLanguage} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
    </Suspense>;

    return <div className="account-shell" data-theme={theme}>
        <AuthHeader language={language} theme={theme} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            onLanguage={() => setLanguage(value => value === 'ar' ? 'en' : 'ar')} />
        {applying ? <Suspense fallback={<p className="account-loading" role="status">{t('جارٍ التحميل…', 'Loading…')}</p>}>
            <PharmacyApplication language={language} theme={theme} />
        </Suspense> : <main className="account-panel">
            <aside className="account-banner">
                <div>
                    <h2>{t('أهلًا بك في موجود.', 'Welcome to Mawjood.')}</h2>
                    <p>{t('سجّل الدخول للعثور على الدواء أو إدارة صيدليتك أو إدارة شبكة الصيدليات.', 'Sign in to find medicine, manage your pharmacy, or administer the network.')}</p>
                </div>
            </aside>
            <section className="account-content" aria-labelledby="account-heading">
                <h1 id="account-heading">{title}</h1>
                {recover && <p className="account-note">{adminRecovery
                    ? t('أدخل بريد حساب الإدارة لإرسال رابط الاستعادة.', 'Enter your administrator account email to request a reset link.')
                    : t('أدخل بريد حسابك لإرسال رابط الاستعادة.', 'Enter your account email to request a reset link.')}</p>}
                {notice === 'emailSent' && <p className="account-note" role="status">{t('إذا كان البريد مرتبطًا بحساب مؤهّل، فسيصلك رابط الاستعادة.', 'If the email is linked to an eligible account, you’ll receive a reset link.')}</p>}
                {login && query.get('reset') === '1' && <p className="account-note" role="status">{t('تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.', 'Your password was reset. You can sign in now.')}</p>}
                {message && <p className="account-error" role="alert">{message}</p>}
                {recover && !adminRecovery && <p className="account-note"><a className="account-link" href={link('/admin/forgot-password')}>{t('استعادة حساب الأدمن', 'Recover administrator account')}</a></p>}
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
                            <input name="email" type="email" dir="ltr" autoComplete="username" maxLength={190}
                                value={email} onChange={event => setEmail(event.target.value)} readOnly={reset} required />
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
                            <a className="account-link" href={link('/forgot-password')}>{t('نسيت كلمة المرور؟', 'Forgot password?')}</a>
                        </div>}
                        <button type="submit" className="account-primary" disabled={busy} onMouseDown={event => {
                            if (confirmsPassword && checkFocus) event.preventDefault();
                        }}>{busy ? t('جارٍ التنفيذ…', 'Please wait…')
                            : recover ? t('إرسال رابط الاستعادة', 'Send reset link')
                                : reset ? t('حفظ كلمة المرور الجديدة', 'Save new password') : title}</button>
                    </form>}
                {login && <p className="account-switch">{t('ليس لديك حساب؟', 'New to Mawjood?')} <a className="account-link"
                    href={link('/signup', query.get('from') === 'owner')}>{t('إنشاء حساب', 'Create account')}</a></p>}
                {!login && !signupNeedsLogin && <p className="account-switch"><a className="account-link" href={link('/login')}>
                    {t('العودة إلى تسجيل الدخول', 'Back to sign in')}</a></p>}
            </section>
        </main>}
    </div>;
}
