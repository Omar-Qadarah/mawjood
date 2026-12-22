import { useLayoutEffect } from 'react';
import { useLocation, useRouteError } from 'react-router';
import { retryMissingAsset } from '../router/retryMissingAsset.js';

export default function ErrorPage() {
    const error = useRouteError();
    const location = useLocation();
    const { language, errorPages: copy } = window.mawjood.settings;
    const ar = language === 'ar';
    const code = String(error?.status || 500);
    const [title, description] = copy[code] ?? copy.other;
    const query = new URLSearchParams(location.search);
    query.set('lang', ar ? 'en' : 'ar');
    const home = '/?lang=' + language;

    useLayoutEffect(() => {
        if (retryMissingAsset(error)) return;
        document.title = [code, title, copy.brand].join(' · ');
        document.body.className = 'mw-error-body';
        window.scrollTo(0, 0);
    }, [code, title, copy.brand, error]);

    return <main className="mw-error" data-code={code} aria-labelledby="error-title">
        <link rel="stylesheet" href="/css/error-page.css" precedence="default" />
        <div className="mw-error-bar">
            <a className="mw-error-brand" href={home}>
                <img src="/images/customer/mawjood-favicon.svg" width="36" height="36" alt="" />
                {copy.brand}
            </a>
            <a className="mw-error-lang" href={'?' + query + location.hash}>{ar ? 'English' : 'العربية'}</a>
        </div>
        <div className="mw-error-content">
            <div className="mw-error-art" aria-hidden="true" dir="ltr">
                {code[1] === '0' ? <>{code[0]}<span />{code[2]}</> : code}
            </div>
            <h1 id="error-title" aria-live="assertive"><span className="mw-error-sr">{code} · </span>{title}</h1>
            <p>{description}</p>
            <div className="mw-error-actions">
                {code !== '403' && code !== '404' && <button onClick={() => window.location.reload()}>{copy.retry}</button>}
                <a href={home}>{copy.home}</a>
                {code === '404' && <a href={'/search?lang=' + language}>{copy.search}</a>}
            </div>
        </div>
    </main>;
}
