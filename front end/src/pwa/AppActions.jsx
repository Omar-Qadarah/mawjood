import { useEffect, useState, useSyncExternalStore } from 'react';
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
    useEffect(() => {
        if (!push || Notification.permission !== 'granted') return;
        let ignore = false;
        setBusy(true);
        currentSubscription().then(async sub => {
            if (!sub) return;
            const result = await request(path, { method:'POST', body:{ endpoint:sub.endpoint } });
            if (!ignore) setActive(result.active);
        }).catch(() => {}).finally(() => { if (!ignore) setBusy(false); });
        return () => { ignore = true; };
    }, [push]);

    async function toggle() {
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
            setActive(!active);
        } catch {
            setHint(Notification.permission === 'denied'
                ? t('اسمح بالإشعارات من إعدادات المتصفح.', 'Allow notifications in your browser settings.')
                : t('تعذّر تغيير الإشعارات. حاول مجددًا.', 'Could not change notifications. Try again.'));
        } finally { setChanging(false); setBusy(false); }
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
