import { request } from './laravel';

const checkout = id => '/reservations/' + id + '/stripe-sandbox';

export const startCheckout = id => request(checkout(id), { method: 'POST' });
export const refreshCheckout = (id, signal) => request(checkout(id) + '/status', { method: 'POST', signal });
