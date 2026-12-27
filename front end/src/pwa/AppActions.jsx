import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { request } from '../services/laravel';
import { applyUpdate, canInstall, canPush, currentSubscription, enablePush, install, ios, snapshot, subscribe, updateReady } from './client';
import './actions.css';

export default function AppActions({ language, notifications = false, notificationsOnly = false, notificationIcon }) {
    useSyncExternalStore(subscribe, snapshot);
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [active, setActive] = useState(false);
    const [busy, setBusy] = useState(false);
    const [changing, setChanging] = useState(false);
    const [hint, setHint] = useState('');
    const push = Boolean(notifications && canPush());
    const path = '/push-subscriptions';
    const pending = useRef(false);
    const [refresh, setRefresh] = useState(0);
    useEffect(() => {
        if (!push) return;
        const update = () => setRefresh(value => value + 1);
        const sync = event => {
            setActive(event.detail);
            setHint('');
        };
        let permission;
        let disposed = false;
        navigator.permissions?.query({ name:'notifications' }).then(result => {
            if (disposed) return;
            permission = result;
            permission.addEventListener('change', update);
        }).catch(() => {});
        window.addEventListener('online', update);
        window.addEventListener('mawjood:push-changed', sync);
        return () => {
            disposed = true;
            permission?.removeEventListener('change', update);
            window.removeEventListener('online', update);
            window.removeEventListener('mawjood:push-changed', sync);
        };
    }, [push]);

    useEffect(() => {
        if (!push) return;
        if (Notification.permission !== 'granted') {
            setBusy(false);
            setActive(false);
            return;
        }
        let ignore = false;
        setBusy(true);
        currentSubscription().then(async sub => {
            if (ignore || pending.current) return;
            const result = sub && await request(path, { method:'POST', body:{ endpoint:sub.endpoint, language } });
            if (!ignore && !pending.current) {
                setActive(Boolean(result?.active));
                setHint('');
            }
        }).catch(() => {
            if (!ignore) setHint(t('تعذّر التحقق من حالة الإشعارات.', 'Could not check device alerts.'));
        }).finally(() => { if (!ignore && !pending.current) setBusy(false); });
        return () => { ignore = true; };
    }, [push, language, refresh]);

    async function toggle() {
        if (busy || pending.current) return;
        pending.current = true;
        setBusy(true);
        setChanging(true);
        setHint('');
        try {
            if (active) {
                const sub = await currentSubscription();
                if (sub) {
                    await request(path, { method:'DELETE', body:{ endpoint:sub.endpoint } });
                    await sub.unsubscribe().catch(() => {});
                }
            } else {
                const sub = await enablePush();
                const { endpoint, keys } = sub.toJSON();
                await request(path, { method:'PUT', body:{ endpoint, keys, language } });
            }
            window.dispatchEvent(new CustomEvent('mawjood:push-changed', { detail: !active }));
        } catch {
            setHint(Notification.permission === 'denied'
                ? t('اسمح بالإشعارات من إعدادات المتصفح.', 'Allow notifications in your browser settings.')
                : t('تعذّر تغيير الإشعارات. حاول مجددًا.', 'Could not change notifications. Try again.'));
        } finally { pending.current = false; setChanging(false); setBusy(false); }
    }
    if (notificationsOnly && !push) return null;
    if (!canInstall() && !push && !updateReady() && !hint) return null;
    return <div className="mw-app-actions">
        {!notificationsOnly && canInstall() && <button type="button" onClick={() => ios
            ? setHint(t('من قائمة المشاركة اختر «إضافة إلى الشاشة الرئيسية».', 'Tap Share, then Add to Home Screen.'))
            : install().catch(() => setHint(t('جرّب التثبيت من قائمة المتصفح.', 'Try installing from the browser menu.')))}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>
            {t('تثبيت موجود', 'Install Mawjood')}
        </button>}
        {push && <button type="button" disabled={busy} aria-busy={busy} aria-pressed={changing ? !active : active} onClick={toggle}>
            {notificationIcon?.(changing ? !active : active) ?? <span aria-hidden="true">{active ? '✓' : '○'}</span>}
            {changing ? t('جارٍ الحفظ…', 'Saving…') : notificationsOnly ? t('إشعارات الجهاز', 'Device alerts') : active ? t('إيقاف إشعارات الجهاز', 'Turn off device alerts') : t('تفعيل إشعارات الجهاز', 'Enable device alerts')}
            {notificationsOnly && <span className="device-alert-switch" aria-hidden="true" />}
        </button>}
        {!notificationsOnly && updateReady() && <button type="button" onClick={() => {
            if (confirm(t('احفظ تعديلاتك أولًا. إعادة تحميل التطبيق الآن؟', 'Save your changes first. Reload the app now?'))) applyUpdate();
        }}>{t('تحديث التطبيق', 'Update app')}</button>}
        {hint && <small role="status">{hint}</small>}
    </div>;
}
