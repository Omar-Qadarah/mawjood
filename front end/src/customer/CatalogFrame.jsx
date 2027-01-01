import { useState } from 'react';

// Only the image moves. Search measures the article and uses its pointer events for map pins.
export default function CatalogFrame({ className, children, onPointerEnter, onPointerLeave, ...props }) {
    const [expanded, setExpanded] = useState(false);
    return <article {...props} className={className + ' mw-capture'} data-expanded={expanded}
        onPointerEnter={event => {
            if (event.pointerType === 'mouse') setExpanded(true);
            onPointerEnter?.(event);
        }}
        onPointerLeave={event => {
            setExpanded(false);
            onPointerLeave?.(event);
        }}
        onKeyDown={event => {
            if (event.key === 'Escape' && !event.target.closest('dialog')) setExpanded(false);
        }}>
        {children}
    </article>;
}

