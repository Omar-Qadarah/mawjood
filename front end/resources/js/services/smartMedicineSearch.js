import client from './api';
import { laravelSettings, request } from './laravel';

export async function suggestMedicine(search, signal) {
    await client.get(laravelSettings.csrfUrl || '/sanctum/csrf-cookie', { signal });
    return request('/medicines/smart-search', { method: 'POST', body: { search }, signal });
}
