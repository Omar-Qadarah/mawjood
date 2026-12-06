import client from './api';
import { laravelSettings, request } from './laravel';

export async function suggestMedicine(search, signal) {
    await client.get(laravelSettings.csrfUrl, { signal });
    return request('/medicines/smart-search', { method: 'POST', body: { search }, signal });
}
