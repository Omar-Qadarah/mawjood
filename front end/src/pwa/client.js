const available = import.meta.env.PROD && window.isSecureContext && 'serviceWorker' in navigator;
let prompt;
let worker;
const listeners = new Set();
let revision = 0;
function changed() {
    revision++;
    listeners.forEach(listener => listener());
}
export const snapshot = () => revision;
export function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
export const installed = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
export const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const canInstall = () => available && !installed() && Boolean(prompt || ios);
export const canPush = () => worker?.active && window.mawjood.settings.pushKey && 'PushManager' in window && 'Notification' in window;
export const updateReady = () => worker?.waiting && navigator.serviceWorker.controller;
export async function install() {
    if (!prompt) return;
    const choice = prompt;
    prompt = null;
    changed();
    await choice.prompt();
}
export function applyUpdate() {
    if (!updateReady()) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once:true });
    worker.waiting.postMessage('activate-update');
}
export async function currentSubscription() {
    return worker.pushManager.getSubscription();
}
export async function enablePush() {
    if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') throw new Error('permission');
    const existing = await currentSubscription();
    const key = window.mawjood.settings.pushKey;
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    if (existing && existing.options.applicationServerKey) {
        const current = new Uint8Array(existing.options.applicationServerKey);
        if (bytes.length === current.length && bytes.every((value, i) => current[i] === value)) return existing;
        await existing.unsubscribe();
    }
    return worker.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:bytes });
}
if (available) {
    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        prompt = event;
        changed();
    });
    window.addEventListener('appinstalled', () => { prompt = null; changed(); });
    async function register() {
        try {
            const version = new URL(import.meta.url).pathname.split('/').pop();
            worker = await navigator.serviceWorker.register('/sw.js?v=' + encodeURIComponent(version), { updateViaCache:'none' });
            const watch = () => worker.installing?.addEventListener('statechange', changed);
            worker.addEventListener('updatefound', watch);
            watch();
            await navigator.serviceWorker.ready;
            changed();
        } catch { /* Browsing still works when service workers are blocked. */ }
    }
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once:true });
}
