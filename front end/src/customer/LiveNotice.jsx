import { useEffect, useRef, useState } from 'react';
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

export default function LiveNotice({ title, href }) {
    const ref = useRef(null);
    const [visible, setVisible] = useState(true);
    useEffect(() => {
        const timer = setTimeout(() => setVisible(false), 5500);
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            ref.current.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 220);
        }
        try { chime(); } catch { /* Sound is optional. */ }
        return () => clearTimeout(timer);
    }, []);
    return visible && <div className="booking-live-notice" role="status" ref={ref}>
        <Link to={href} onClick={() => setVisible(false)}>{title}</Link>
    </div>;
}
