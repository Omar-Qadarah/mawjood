import { useEffect, useId, useRef, useState } from 'react';

export default function useAnchoredPopover(onClose, placement) {
    const id = useId();
    const trigger = useRef(null);
    const menu = useRef(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!open) return;

        const panel = menu.current;
        function dismiss(event) {
            if (panel.matches(':popover-open') && !panel.contains(event.target instanceof Node ? event.target : null)) {
                // Ignore the scroll used to make room below the trigger.
                if (placement === 'bottom' && event.type === 'scroll' &&
                    Math.abs(trigger.current.getBoundingClientRect().bottom + 10 - parseFloat(panel.style.top)) < 1) return;
                panel.hidePopover();
            }
        }

        window.addEventListener('scroll', dismiss, true);
        window.addEventListener('resize', dismiss);
        return () => {
            window.removeEventListener('scroll', dismiss, true);
            window.removeEventListener('resize', dismiss);
        };
    }, [open, placement]);

    function onToggle(event) {
        const panel = event.currentTarget;
        const shown = event.newState === 'open';
        setOpen(shown);
        if (!shown) {
            onClose?.();
            return;
        }

        const belowButton = placement === 'bottom';
        const { offsetWidth: width, offsetHeight: height } = panel;
        if (belowButton && trigger.current.getBoundingClientRect().bottom + height + 18 > window.innerHeight) {
            trigger.current.style.scrollMarginBottom = (height + 18) + 'px';
            trigger.current.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            trigger.current.style.removeProperty('scroll-margin-bottom');
        }
        const anchor = trigger.current.getBoundingClientRect();
        const center = anchor.left + anchor.width / 2;
        const below = anchor.bottom + (belowButton ? 10 : 6);
        const above = anchor.top - height - 6;
        const top = !belowButton && below + height + 8 > window.innerHeight && above >= 8 ? above : below;
        const left = Math.max(8, Math.min(belowButton ? center - width / 2 : anchor.right - width, window.innerWidth - width - 8));
        panel.style.top = Math.max(8, Math.min(top, window.innerHeight - height - 8)) + 'px';
        panel.style.left = left + 'px';
        if (belowButton) panel.style.setProperty('--tip', (center - left) + 'px');
        (panel.querySelector('button[aria-pressed="true"]') ?? panel.querySelector('button:not(:disabled)') ?? panel)
            .focus({ preventScroll: true });
    }

    function close() {
        menu.current.hidePopover();
        trigger.current?.focus({ preventScroll: true });
    }

    return { id, trigger, menu, onToggle, close };
}
