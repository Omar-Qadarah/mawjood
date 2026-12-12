import { request } from './laravel';

const address = '/customer/address';
export const getCustomerAddress = signal => request(address, { signal });
export const saveCustomerAddress = body => request(address, { method: 'PATCH', body });
export const removeCustomerAddress = () => request(address, { method: 'DELETE' });
