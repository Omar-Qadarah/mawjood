export default function PageControls({ current, last, busy, onPage, hrefFor, previous, next, children, className, buttonClass, label }) {
    const Container = label ? 'nav' : 'div';
    function control(target, text) {
        const outside = target < current ? current <= 1 : current >= last;
        if (hrefFor) return !outside && <a className={buttonClass} href={hrefFor(target)}>{text}</a>;
        return <button type="button" className={buttonClass} disabled={busy || outside}
            onClick={() => onPage(target)}>{text}</button>;
    }

    return <Container className={className} aria-label={label}>
        {control(current - 1, previous)}
        {children}
        {control(current + 1, next)}
    </Container>;
}
