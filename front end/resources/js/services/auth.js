import client from './api';
import { laravelSettings, request } from './laravel';

async function submitAuthForm(path, body) {
    try {
        await client.get(laravelSettings.csrfUrl);
    } catch {
        throw new Error('Could not start the sign-in session.');
    }

    return (await request(path, { method: 'POST', body }))?.data;
}

export const getSession = signal => request('/auth/me', { signal });
export const signIn = credentials => submitAuthForm('/auth/login', credentials);
export const signOut = () => request('/auth/logout', { method: 'POST' });
export const signUp = details => submitAuthForm('/auth/register', details);
export const requestAdminPasswordReset = email => submitAuthForm('/auth/admin/forgot-password', { email });
export const resetAdminPassword = details => submitAuthForm('/auth/admin/reset-password', details);
