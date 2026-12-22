import Toast from '../components/Toast.jsx';
import { useEffect } from 'react';
import { Link } from 'react-router';

function chime() {
    if (!navigator.userActivation?.hasBeenActive || !window.AudioContext) return;
    const context = new AudioContext();
    if (context.state !== 'running') {
        context.close();
        return;
    }
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 660;
    volume.gain.value = 0.035;
    volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.24);
    tone.connect(volume).connect(context.destination);
    tone.onended = () => context.close();
    tone.start();
    tone.stop(context.currentTime + 0.25);
}

export default function LiveNotice({ title, href, event, onDismiss }) {
    useEffect(() => {
        try { chime(); } catch { /* Sound is optional. */ }
    }, []);
    const tone = ['payment_failed', 'rejected'].includes(event) ? 'error'
        : ['expired', 'cancelled', 'refund_review', 'pickup_reminder'].includes(event) ? 'warning'
        : event === 'refund_started' ? 'info' : 'success';
    return <Toast className="booking-live-notice" tone={tone} onDismiss={onDismiss}>
        <Link to={href} onClick={onDismiss}>{title}</Link>
    </Toast>;
}
