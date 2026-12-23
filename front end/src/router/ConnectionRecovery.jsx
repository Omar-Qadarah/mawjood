import { resolveDraft } from '../services/draftSync.js';
import { useLayoutEffect, useRef, useState } from 'react';
import client from '../services/api.js';
import './ConnectionRecovery.css';

export default function ConnectionRecovery({ accountId, role }) {
    const dialog = useRef(null);
    const syncDialog = useRef(null);
    const [issues, setIssues] = useState([]);
    const issue = issues[0];
    useLayoutEffect(() => {
        function report({ detail }) {
            setIssues(previous => [...previous.filter(item => item.slot !== detail.slot), detail]);
        }
        window.addEventListener('mawjood:draft-notice', report);
        return () => window.removeEventListener('mawjood:draft-notice', report);
    }, []);
    useLayoutEffect(() => {
        if (issue && !syncDialog.current.open) syncDialog.current.showModal();
        if (!issue) syncDialog.current.close();
    }, [issue]);
    function dismissIssue() {
        setIssues(previous => previous.slice(1));
    }
    const banner = useRef(null);
    const [message, setMessage] = useState('');
    const [status, setStatus] = useState('');
    const verify = useRef(null);
    const settings = window.mawjood.settings;
    const t = (ar, en) => document.documentElement.lang === 'ar' ? ar : en;

    useLayoutEffect(() => {
        const modal = dialog.current;
        let timer, checking = false, disposed = false;
        const offline = () => t('انقطع الاتصال. اترك الصفحة مفتوحة للحفاظ على مدخلاتك.', 'Offline. Keep this page open to retain your entries.');
        function notify(text, persistent = false) {
            clearTimeout(timer);
            setMessage(text);
            if (!persistent) timer = setTimeout(() => setMessage(''), 6000);
        }
        async function check() {
            if (checking || disposed || !modal.open) return;
            if (!navigator.onLine) return setStatus(offline());
            checking = true;
            setStatus(t('نتحقق من الجلسة…', 'Checking your session…'));
            try {
                const response = await fetch(settings.apiBase + '/auth/me', {
                    cache: 'no-store', headers: { Accept: 'application/json' },
                });
                if (disposed) return;
                if (response.status === 401) return setStatus(t('سجّل الدخول بنفس الحساب، ثم ارجع لهذا التبويب.', 'Sign in with the same account, then return to this tab.'));
                if (!response.ok) throw new Error();
                const { data } = await response.json();
                if (disposed) return;
                if (String(data.id) !== accountId || data.portal !== role) {
                    setStatus(t('الحساب مختلف. ارجع للحساب الأصلي للمتابعة.', 'Different account. Switch back to the original account to continue.'));
                    return;
                }
                const csrf = await fetch(settings.csrfUrl, { cache: 'no-store', headers: { Accept: 'application/json' } });
                if (!csrf.ok || csrf.redirected || disposed) throw new Error();
                modal.close();
                notify(t('رجع الاتصال بالحساب. راجع مدخلاتك قبل الإرسال.', 'Session restored. Review your entries before submitting.'));
                window.dispatchEvent(new Event('mawjood:restored'));
            } catch {
                if (!disposed) setStatus(t('تعذّر التحقق. جرّب مرة ثانية.', 'Could not verify your session. Try again.'));
            } finally {
                checking = false;
            }
        }
        verify.current = check;
        function lost() {
            if (modal.open) setStatus(offline());
            else notify(offline(), true);
        }
        function back() {
            if (modal.open) check();
            else notify(t('رجع الاتصال. راجع حالة الطلب قبل إعادة إرساله.', 'Back online. Check the request status before retrying.'));
        }
        function storage(event) {
            if (event.key === 'mawjood.session.signed-in') lock();
        }
        function lock() {
            if (!modal.open) {
                setMessage('');
                modal.showModal();
            }
            check();
        }
        const guard = client.interceptors.request.use(config => {
            if (!['get', 'head', 'options'].includes(config.method)) {
                if (modal.open || !navigator.onLine) {
                    if (!navigator.onLine) lost();
                    throw new Error(t('لم يُرسل الطلب. تحقّق من الاتصال والجلسة.', 'Request not sent. Check your connection and session.'));
                }
            }
            return config;
        });
        const errors = client.interceptors.response.use(undefined, error => {
            if (disposed) return Promise.reject(error);
            if ([401, 419].includes(error.response?.status) && !document.querySelector('form[data-signing-out]')) {
                lock();
                error.recoveryMessage = t('راجع الطلب بعد استعادة الجلسة.', 'Review your request after restoring the session.');
            } else if (error.code === 'ERR_NETWORK' && error.config?.method !== 'get') {
                notify(t('ما وصلنا تأكيد. تحقّق من حالة العملية قبل تكرارها.', 'No confirmation received. Check the operation before trying again.'), !navigator.onLine);
            }
            return Promise.reject(error);
        });
        window.addEventListener('offline', lost);
        window.addEventListener('online', back);
        window.addEventListener('focus', check);
        window.addEventListener('mawjood:session-required', lock);
        window.addEventListener('storage', storage);
        if (!navigator.onLine) lost();
        return () => {
            disposed = true;
            clearTimeout(timer);
            client.interceptors.request.eject(guard);
            client.interceptors.response.eject(errors);
            window.removeEventListener('offline', lost);
            window.removeEventListener('online', back);
            window.removeEventListener('focus', check);
            window.removeEventListener('mawjood:session-required', lock);
            window.removeEventListener('storage', storage);
        };
    }, [accountId, role, settings]);

    useLayoutEffect(() => {
        if (message) banner.current.showPopover?.();
        else banner.current.hidePopover?.();
    }, [message]);

    return <>
        <div className="mw-connection" ref={banner} role="status" popover="manual" hidden={!message}>{message}</div>
        <dialog className="mw-session" ref={syncDialog} onCancel={dismissIssue} aria-labelledby="sync-title">
            <h2 id="sync-title">{t('مزامنة المسودة', 'Draft sync')}</h2>
            {issue && <>
                <p>{issue.conflict
                    ? t('تغيّرت هذه المسودة على جهاز آخر. اختر النسخة التي تريد الاحتفاظ بها.', 'This draft changed on another device. Choose which version to keep.')
                    : t('تعذّر إرسال التعديل. بقي محفوظًا على هذا الجهاز.', 'Could not sync. Your change is saved on this device.')}</p>
                <button type="button" onClick={() => { resolveDraft(issue.slot, false); dismissIssue(); }}>
                    {issue.conflict ? t('اعتماد تعديل هذا الجهاز', 'Use this device’s change') : t('إعادة المحاولة', 'Retry')}
                </button>
                {issue.conflict && <button type="button" onClick={() => resolveDraft(issue.slot, true)}>
                    {t('استعادة نسخة الحساب وإعادة التحميل', 'Use account version and reload')}
                </button>}
                <button type="button" onClick={dismissIssue}>{t('لاحقًا', 'Later')}</button>
            </>}
        </dialog>
        <dialog ref={dialog} className="mw-session" data-session-lock aria-labelledby="mw-session-title" onCancel={event => event.preventDefault()}>
            <h2 id="mw-session-title">{t('تأكيد الجلسة', 'Verify your session')}</h2>
            <p>{t('مدخلاتك باقية في هذا التبويب. ما رح نعيد إرسال أي عملية تلقائيًا.', 'Your entries stay in this tab. No action will be resubmitted automatically.')}</p>
            <p role="status">{status}</p>
            <a target="_blank" rel="noopener" href={(role === 'admin' ? settings.adminLoginUrl : settings.loginUrl) + '?lang=' + document.documentElement.lang}>
                {t('تسجيل الدخول بتبويب جديد', 'Sign in in a new tab')}
            </a>
            <button type="button" onClick={() => verify.current()}>{t('تحقّق مجددًا', 'Check again')}</button>
            <button type="button" onClick={() => window.location.reload()}>{t('تجاهل المدخلات وإعادة التحميل', 'Discard entries and reload')}</button>
        </dialog>
    </>;
}
