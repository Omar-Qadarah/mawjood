import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './Toast.css';

const duration = 4000;

// A modal dialog occupies the browser's top layer, above any body-level z-index.
function useToastStack(anchor) {
    const [stack, setStack] = useState(null);
    useLayoutEffect(() => {
        const parent = anchor.current.closest('dialog') ?? document.body;
        let host = parent.querySelector(':scope > .mw-toast-stack');
        if (!host) {
            host = document.createElement('div');
            host.className = 'mw-toast-stack';
            parent.appendChild(host);
        }
        setStack(host);
        return () => {
            queueMicrotask(() => {
                if (!host.childElementCount) host.remove();
            });
        };
    }, [anchor]);
    return stack;
}

function ToastItem({ children, tone, detail, action, onDismiss, className = '', ...attributes }) {
    const anchor = useRef(null);
    const stack = useToastStack(anchor);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [closed, setClosed] = useState(false);
    const remaining = useRef(duration);
    const paused = hovered || focused;
    const closeHandler = useRef(onDismiss);
    useLayoutEffect(() => { closeHandler.current = onDismiss; });

    function dismiss() {
        setClosed(true);
        closeHandler.current?.();
    }

    useEffect(() => {
        if (!stack || closed || paused) return;
        const started = performance.now();
        const timer = window.setTimeout(dismiss, remaining.current);
        return () => {
            window.clearTimeout(timer);
            remaining.current = Math.max(0, remaining.current - (performance.now() - started));
        };
    }, [stack, closed, paused]);

    if (closed) return null;
    const source = anchor.current;
    const lang = source?.closest('[lang]')?.lang || document.documentElement.lang;
    const mode = source?.closest('[data-theme]')?.dataset.theme ?? document.documentElement.dataset.customerTheme;
    const symbol = tone === 'success' ? 'm5 12 4 4L19 6' : tone === 'info' ? 'M12 11v7m0-12v.1' : 'M12 5v9m0 4v.1';

    return <>
        <span hidden ref={anchor} />
        {stack && createPortal(
            <div {...attributes} className={('mw-toast ' + className).trim()} data-tone={tone}
                data-mode={mode} dir={source.closest('[dir=rtl],[dir=ltr]')?.dir || (lang === 'ar' ? 'rtl' : 'ltr')}
                lang={lang} role={tone === 'error' ? 'alert' : 'status'} aria-atomic="true"
                onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true); }}
                onPointerLeave={() => setHovered(false)}
                onFocus={() => setFocused(true)}
                onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={symbol} />
                </svg>
                <div className="mw-toast-copy">
                    <strong>{children}</strong>
                    {detail && <div className="mw-toast-detail">{detail}</div>}
                </div>
                {action}
                <span aria-hidden="true" className="mw-toast-timer" style={{ animationDuration: duration + 'ms', animationPlayState: paused ? 'paused' : 'running' }} />
                <button className="mw-toast-dismiss" type="button" onClick={dismiss}
                    aria-label={lang?.startsWith('ar') ? 'إغلاق الإشعار' : 'Dismiss notification'}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
            </div>, stack)}
    </>;
}

export default function Toast({ children, error, tone = error ? 'error' : 'success', ...props }) {
    if (!children) return null;
    return <ToastItem key={tone + ':' + (typeof children === 'string' ? children : '')} tone={tone} {...props}>{children}</ToastItem>;
}
