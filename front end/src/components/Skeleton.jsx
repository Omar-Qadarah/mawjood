import './skeleton.css';

function Shape({ variant }) {
    if (variant === 'compact') return <span className="mw-placeholder-line" />;
    if (variant === 'table') return Array.from({ length: 5 }, (_, index) =>
        <span className="mw-placeholder-row" key={index}><i /><i /><i /><i /></span>);
    if (variant === 'chart') return <span className="mw-placeholder-chart">
        {[36, 58, 47, 72, 62, 84, 69, 95].map(height => <i key={height} style={{ height: height + '%' }} />)}
    </span>;
    return <>
        {variant === 'product' && <span className="mw-placeholder-photo" />}
        <span className="mw-placeholder-heading">
            {variant !== 'product' && <i />}
            <span><i /><i /></span>
        </span>
        {variant !== 'notification' && <>
            <span className="mw-placeholder-line" />
            <span className="mw-placeholder-line" />
            <span className="mw-placeholder-footer"><i /><i /></span>
        </>}
    </>;
}

// Return siblings so the actual grid determines columns and breakpoints.
// Only the first placeholder announces the loading state.
export default function Skeleton({ variant = 'detail', count = 1, label, className = '' }) {
    const status = label || (document.documentElement.lang === 'ar' ? 'جارٍ التحميل…' : 'Loading…');
    return Array.from({ length: count }, (_, index) =>
        <span key={index} className={`mw-placeholder mw-placeholder--${variant} ${className}`}
            role={index === 0 ? 'status' : undefined} aria-hidden={index !== 0 || undefined}>
            {index === 0 && <span className="mw-loading-label">{status}</span>}
            <span className="mw-placeholder-shapes" aria-hidden="true"><Shape variant={variant} /></span>
        </span>);
}
