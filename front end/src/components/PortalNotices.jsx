import { useSyncExternalStore } from 'react';

const listeners = new Set();
let timer;
let now = Date.now();
function tick() {
    now = Date.now();
    listeners.forEach(listener => listener());
}

function subscribe(listener) {
    if (!listeners.size) {
        now = Date.now();
        timer = setInterval(tick, 60000);
        document.addEventListener('visibilitychange', tick);
    }
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (!listeners.size) {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', tick);
        }
    };
}

const readClock = () => now;
const numbers = { ar: new Intl.NumberFormat('ar-JO'), en: new Intl.NumberFormat('en') };
const relative = { ar: new Intl.RelativeTimeFormat('ar-JO'), en: new Intl.RelativeTimeFormat('en') };

export function ReviewAge({ submitted, language }) {
    const clock = useSyncExternalStore(subscribe, readClock);
    const minutes = Math.floor((clock - Date.parse(submitted)) / 60000);
    if (!Number.isFinite(minutes) || minutes < 0) return null;
    const [amount, unit] = minutes >= 1440 ? [Math.floor(minutes / 1440), 'day']
        : minutes >= 60 ? [Math.floor(minutes / 60), 'hour'] : [minutes, 'minute'];
    return <small className="review-age">{amount ? relative[language].format(-amount, unit)
        : language === 'ar' ? 'الآن' : 'Just now'}</small>;
}

export function DeadlineNotice({ deadline, language, showMinutes = false, label }) {
    const clock = useSyncExternalStore(subscribe, readClock);
    const minutes = Math.ceil((Date.parse(deadline) - clock) / 60000);
    if (!Number.isFinite(minutes) || (!showMinutes && minutes > 60)) return null;
    const ar = language === 'ar';
    const duration = numbers[language].format(minutes);
    const text = minutes <= 0 ? (ar ? 'انتهت المهلة' : 'Overdue')
        : ar ? 'متبقي ' + duration + ' د' : duration + ' min left';
    if (minutes > 60) return <time dateTime={deadline}>{text}</time>;
    return <time className="portal-notice" data-tone={minutes <= 0 ? 'danger' : 'warning'} dateTime={deadline}>
        <svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13" stroke="currentColor" fill="none" strokeWidth="1.5">
            <circle cx="8" cy="8" r="6.5" /><path d="M8 4v4l3 2" />
        </svg>
        {label ? label + ' · ' + text : text}
    </time>;
}
