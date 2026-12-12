import { useEffect, useRef } from 'react';

export default function useGlassFeedback() {
    const glassFeedback = useRef(null);
    useEffect(() => () => window.clearTimeout(glassFeedback.current?.timeout), []);

    return function showGlassFeedback(event) {
        const button = event.target.closest('button');
        if (!button || button.disabled) return;
        const previous = glassFeedback.current;
        window.clearTimeout(previous?.timeout);
        previous?.button.removeAttribute('data-glass-pressed');
        button.setAttribute('data-glass-pressed', '');
        glassFeedback.current = {
            button,
            timeout: window.setTimeout(() => {
                button.removeAttribute('data-glass-pressed');
                glassFeedback.current = null;
            }, 260),
        };
    };
}
