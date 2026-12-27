import PortalKeys from './PortalKeys.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import OwnerSidebar from './OwnerSidebar.jsx';
import OwnerSignOutDialog from '../../features/profile/OwnerSignOutDialog.jsx';
import OwnerFloatingToolbar from './OwnerFloatingToolbar.jsx';

export default function OwnerLayout({
    children,
    footer,
    language = 'ar',
    theme = 'dark',
    mobileOpen: controlledMobileOpen,
    onMobileOpenChange,
    onShortcut,
    shortcutState,
    searchItems,
    searchEndpoint,
    onSearchSelect,
    onMobileClose,
    ...sidebarProps
}) {
    const sidebarId = useId();
    const [signOutOpen, setSignOutOpen] = useState(false);
    const [defaultMobileOpen, setMobileOpen] = useState(false);
    const mobileOpen = controlledMobileOpen ?? defaultMobileOpen;
    const updateMobileOpen = (open, restoreFocus = true) => {
        if (controlledMobileOpen === undefined) setMobileOpen(open);
        onMobileOpenChange?.(open);
        if (!open) {
            onMobileClose?.();
            if (restoreFocus) frameRef.current?.querySelector('.owner-toolbar-mobile-menu')?.focus({ preventScroll: true });
        }
    };
    const frameRef = useRef(null);
    const [scrollEdges, setScrollEdges] = useState({ top: null, bottom: null });

    useEffect(() => {
        const frame = frameRef.current;

        function updateEdges() {
            const { top, bottom } = frame.getBoundingClientRect();
            const viewportHeight = document.documentElement.clientHeight;
            const visible = bottom > 0 && top < viewportHeight;
            const topInset = visible && top < -2 ? -top : null;
            const bottomInset = visible && bottom > viewportHeight + 2 ? bottom - viewportHeight : null;

            setScrollEdges(current => current.top === topInset && current.bottom === bottomInset
                ? current
                : { top: topInset, bottom: bottomInset });
        }

        const resizeObserver = new ResizeObserver(updateEdges);
        resizeObserver.observe(frame);
        window.addEventListener('scroll', updateEdges, { passive: true });
        window.addEventListener('resize', updateEdges);
        updateEdges();

        return () => {
            resizeObserver.disconnect();
            window.removeEventListener('scroll', updateEdges);
            window.removeEventListener('resize', updateEdges);
        };
    }, []);

    useEffect(() => {
        if (!mobileOpen) return;

        const frame = frameRef.current;
        frame.querySelector('.owner-sidebar [aria-current="page"]')?.focus({ preventScroll: true });
        const observer = new ResizeObserver(() => {
            if (frame.closest('.owner-layout').clientWidth > 1024) updateMobileOpen(false, false);
        });
        observer.observe(frame);

        function closeWithEscape(event) {
            if (event.key === 'Escape' && !event.defaultPrevented &&
                !frameRef.current.querySelector('.owner-sidebar-account-menu:popover-open')) {
                event.preventDefault();
                updateMobileOpen(false);
            }
        }

        window.addEventListener('keydown', closeWithEscape);
        return () => {
            observer.disconnect();
            window.removeEventListener('keydown', closeWithEscape);
        };
    }, [mobileOpen, controlledMobileOpen, onMobileOpenChange, onMobileClose]);

    const locale = language === 'en' ? 'en' : 'ar';

    return (
        <div className="owner-layout" dir={locale === 'ar' ? 'rtl' : 'ltr'} lang={locale} data-theme={theme}>
            <PortalKeys language={locale} navigate={sidebarProps.onNavigate} page={sidebarProps.activePage} />
            <style>{layoutStyles}</style>
            <div className="owner-layout-frame" ref={frameRef}>
                <OwnerSidebar
                    {...sidebarProps}
                    language={locale}
                    theme={theme}
                    sidebarId={sidebarId}
                    mobileOpen={mobileOpen}
                    onMobileClose={() => updateMobileOpen(false)}
                    onSignOut={() => setSignOutOpen(true)}
                />
                <main className="owner-layout-content" inert={mobileOpen || undefined}>
                    {children}
                </main>
                <div className="owner-layout-scroll-edges" aria-hidden="true">
                    {scrollEdges.top !== null && <span style={{ insetBlockStart: scrollEdges.top }} />}
                    {scrollEdges.bottom !== null && <span className="owner-layout-scroll-bottom" style={{ insetBlockEnd: scrollEdges.bottom }} />}
                </div>
                <OwnerFloatingToolbar
                    language={locale}
                    activePage={sidebarProps.activePage}
                    sidebarId={sidebarId}
                    mobileOpen={mobileOpen}
                    onToggleMobile={() => updateMobileOpen(!mobileOpen)}
                    onNavigate={sidebarProps.onNavigate}
                    onSignOut={() => setSignOutOpen(true)}
                    onShortcut={onShortcut}
                    shortcutState={shortcutState}
                    searchItems={searchItems}
                    searchEndpoint={searchEndpoint}
                    onSearchSelect={onSearchSelect}
                />
            </div>
            {footer}
            {signOutOpen && <OwnerSignOutDialog language={locale} onClose={() => setSignOutOpen(false)} />}
        </div>
    );
}

const layoutStyles = `
.owner-layout {
    --owner-layout-surface: #fff;
    --owner-layout-divider: #e2e5e1;
    --owner-layout-text: #0f1211;
    --owner-layout-shadow: #0f12113b;
    container: owner-layout / inline-size;
    inline-size: 100%;
    margin-inline: auto;
    color: var(--owner-layout-text);
    color-scheme: light;
    font: 14px/1.45 Geist, "IBM Plex Sans Arabic", sans-serif;
}
.owner-layout[data-theme=dark] {
    --owner-layout-surface: #101615;
    --owner-layout-divider: #333;
    --owner-layout-text: #fff;
    --owner-layout-shadow: #000d;
    color-scheme: dark;
}
.owner-layout-frame {
    --owner-sidebar-unit: .06430868cqi;
    --owner-sidebar-width: 100%;
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 298fr) minmax(0, 1223fr);
    gap: calc(11 * var(--owner-sidebar-unit));
    padding-inline-end: calc(12 * var(--owner-sidebar-unit));
    --owner-content-margin: calc(12 * var(--owner-sidebar-unit));
    --owner-content-height: calc(100dvh - 2 * var(--owner-content-margin));
    min-block-size: 100dvh;
    overflow: clip;
    border-radius: calc(24 * var(--owner-sidebar-unit));
    background: var(--owner-layout-divider);
    box-shadow: inset 0 0 0 1px var(--owner-layout-divider);
}
.owner-layout[data-theme=dark] .owner-layout-frame { background: var(--owner-layout-surface); }
.owner-layout-frame > .owner-sidebar {
    grid-column: 1;
    grid-row: 1;
    block-size: min(100dvh, 100%);
}
.owner-layout-content {
    position: relative;
    grid-column: 2;
    grid-row: 1;
    align-self: start;
    box-sizing: border-box;
    min-inline-size: 0;
    min-block-size: var(--owner-content-height);
    margin-block: var(--owner-content-margin);
    border-radius: calc(16 * var(--owner-sidebar-unit));
    background: var(--owner-layout-surface);
    box-shadow: inset 0 0 0 1px var(--owner-layout-divider);
}
.owner-layout-scroll-edges {
    position: absolute;
    inset: 0;
    inset-inline-start: var(--owner-shadow-start, 19.5%);
    z-index: 16;
    pointer-events: none;
}
.owner-layout-scroll-edges > span {
    position: absolute;
    inset-inline: 0;
    block-size: 16px;
    box-sizing: border-box;
    background: linear-gradient(to bottom, var(--owner-layout-shadow), transparent);
}
.owner-layout-scroll-bottom { transform: rotate(180deg); }
.owner-layout[data-theme=dark] .owner-layout-scroll-edges > span { border-block-start: 1px solid #ffffff18; }
@container owner-layout (width <= 1024px) {
    .owner-layout-frame {
        --owner-shadow-start: 0px;
        --owner-mobile-toolbar-space: calc(72px + env(safe-area-inset-bottom, 0px));
        display: block;
        padding: 0;
        --owner-content-margin: 0px;
        border-radius: 16px;
        background: var(--owner-layout-surface);
    }
    .owner-layout-content {
        margin: 0;
        border-radius: inherit;
    }
    .owner-layout-frame > .owner-sidebar { display: none; }
    .owner-layout-frame > .owner-sidebar[data-mobile-open=true] {
        display: flex;
        position: fixed;
        inset-block: 0 var(--owner-mobile-toolbar-space);
        inset-inline-start: 0;
        z-index: 23;
        inline-size: min(255px, 80%);
        block-size: auto;
        max-block-size: none;
        padding-block-start: 18px;
        box-shadow: 0 0 16px #0005;
        border-inline-end: 1px solid var(--owner-layout-divider);
    }
    .owner-layout-frame > .owner-sidebar-backdrop {
        display: block;
        position: fixed;
        inset: 0 0 var(--owner-mobile-toolbar-space);
        z-index: 22;
        border: 0;
        background: #0006;
    }
}
`;

