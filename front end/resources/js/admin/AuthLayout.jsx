import { Brand, Icon } from './ui';

export function AuthHomeLink() {
    return <a className="icon-button login-home" href="/" aria-label="Back to home" title="Back to home"><Icon name="home" /></a>;
}

export function SignupSwitch({ selected, selectionQuery = '' }) {
    return <div className="login-signup">
        <p className="login-signup-label" id="login-signup">Create an account</p>
        <nav className="login-signup-switch" aria-labelledby="login-signup">
            <a href={'/signup' + (selectionQuery ? '?' + selectionQuery : '')}
                aria-current={selected === 'customer' ? 'page' : undefined}>Customer</a>
            <a href={'/signup?from=owner' + (selectionQuery ? '&' + selectionQuery : '')}
                aria-current={selected === 'owner' ? 'page' : undefined}>Pharmacy owner</a>
        </nav>
    </div>;
}

export function AuthLayout({ title, subtitle, brandSubtitle, className, children }) {
    return <main className={className ? 'login-page ' + className : 'login-page'}>
        <section className="login-identity">
            <Brand subtitle={brandSubtitle} />
            <div className="login-intro"><h1>{title}</h1><p>{subtitle}</p></div>
            <div className="login-decoration" aria-hidden="true" />
        </section>
        <section className="login-content"><div className="login-box">{children}</div></section>
    </main>;
}
