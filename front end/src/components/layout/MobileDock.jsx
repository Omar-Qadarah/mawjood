export default function MobileDock({ children, className, ...props }) {
    return <nav className={'mobile-dock ' + className} {...props}>
        {children}
    </nav>;
}
