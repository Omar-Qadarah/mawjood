import client from './api';
import { laravelSettings, request } from './laravel';

async function submitAuthForm(path, body) {
    try {
        await client.get(laravelSettings.csrfUrl);
    } catch {
        throw new Error('Could not start the sign-in session.');
    }

    return request(path, { method: 'POST', body });
}

export const getSession = signal => request('/auth/me', { signal });
async function startSession(path, credentials) {
    const result = await submitAuthForm(path, credentials);
    try {
        localStorage.setItem('mawjood.session.signed-in', String(Date.now()));
    } catch { /* Storage is optional. */ }
    return result;
}

export const signIn = credentials => startSession('/auth/login', credentials);
export const signInAdmin = credentials => startSession('/auth/admin/login', credentials);
export const signOut = () => request('/auth/logout', { method: 'POST' });
export const signUp = async details => (await submitAuthForm('/auth/register', details))?.data;
export const requestPasswordReset = email => submitAuthForm('/auth/forgot-password', { email });
export const resetPassword = details => submitAuthForm('/auth/reset-password', details);
export const requestAdminPasswordReset = email => submitAuthForm('/auth/admin/forgot-password', { email });
export const resetAdminPassword = details => submitAuthForm('/auth/admin/reset-password', details);
