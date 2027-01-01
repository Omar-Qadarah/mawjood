import { expect } from 'playwright/test';

export async function api(page, path, method = 'GET', data) {
    return page.evaluate(
        async ({ path, method, data }) => {
            const token = document.cookie.split('; ').find((v) => v.startsWith('XSRF-TOKEN='));
            const result = await fetch('/api/v1' + path, {
                method,
                body: JSON.stringify(data),
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-XSRF-TOKEN': decodeURIComponent(token?.slice(11) ?? ''),
                },
            });
            const body = await result.json();
            if (!result.ok) throw new Error(path + ' ' + result.status + ' ' + body.message);
            return body;
        },
        { path, method, data },
    );
}

export function deviceVariants(fullMatrix) {
    return fullMatrix === '1'
        ? [true, false].flatMap((mobile) =>
              ['ar', 'en'].flatMap((lang) => ['light', 'dark'].map((theme) => ({ mobile, lang, theme }))),
          )
        : [
              { mobile: true, lang: 'ar', theme: 'dark' },
              { mobile: false, lang: 'en', theme: 'light' },
          ];
}

const initial = 'Playwright-test1!';
const account = (role) => 'playwright-' + role + '@example.test';

async function signIn(page, target, email, password) {
    await page.goto(target + '?lang=en');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

export async function login(page, role) {
    const destination = role === 'customer' ? '/my-profile' : '/' + role;
    await signIn(page, destination, account(role), initial);
    await page.locator('.owner-layout, .admin-root, .customer-profile-card').first().waitFor();
}

export function browserSessions(browser, baseURL, { mobile, lang, theme }) {
    const contexts = [];
    async function session(role, target, email = account(role), password = initial) {
        const context = await browser.newContext({
            baseURL,
            serviceWorkers: 'block',
            isMobile: mobile,
            hasTouch: mobile,
            viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        });
        contexts.push(context);
        await context.route('**/*', (r) =>
            r
                .request()
                .url()
                .startsWith(baseURL + '/')
                ? r.continue()
                : r.abort(),
        );
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        await signIn(page, target, email, password);
        await page.waitForURL((u) => u.pathname === target);
        return page;
    }
    async function startPortals() {
        const [admin, owner, user] = await Promise.all([
            session('admin', '/admin'),
            session('owner', '/owner'),
            session('customer', '/my-profile'),
        ]);
        return { admin, owner, user };
    }
    const click = (el) => (mobile ? el.tap() : el.click());
    async function visit(p, path, customer = false) {
        await p.locator('.owner-layout,.admin-root,.customer-profile-card,.pharmacy-profile').first().waitFor();
        await p.evaluate(
            (settings) => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)),
            { language: lang, theme },
        );
        const url = new URL(path, baseURL);
        url.searchParams.set('lang', lang);
        await p.goto(url.href, { waitUntil: 'domcontentloaded' });
        await expect(p.locator('html')).toHaveAttribute('lang', lang);
        await expect(p.locator(customer ? 'html' : '.owner-layout,.admin-root').first()).toHaveAttribute(
            customer ? 'data-customer-theme' : 'data-theme',
            theme,
        );
    }
    const close = () => Promise.all(contexts.map(context => context.close()));
    return { startPortals, session, visit, click, close };
}

export const callStatus = async (p, path, method = 'GET', data) =>
    p.evaluate(
        async ({ path, method, data }) => {
            const token = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
            return (
                await fetch('/api/v1' + path, {
                    method,
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-XSRF-TOKEN': decodeURIComponent(token.slice(11)),
                    },
                    body: JSON.stringify(data),
                })
            ).status;
        },
        { path, method, data },
    );
