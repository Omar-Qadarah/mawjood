import { request } from './laravel';

const medicines = '/admin/medicines';
const ingredients = '/admin/active-ingredients';

export const listMedicines = (query, signal) => request(medicines, { query, signal });
export const getMedicine = id => request(medicines + '/' + id);
export const saveMedicine = (id, body) =>
    request(medicines + (id ? '/' + id : ''), { method: id ? 'PATCH' : 'POST', body });
export const removeMedicine = id => request(medicines + '/' + id, { method: 'DELETE' });
export const searchAvailableMedicines = query => request('/medicines/search', { query });
export const listIngredients = query => request(ingredients, { query });
export const writeIngredient = (method, id, body) => request(ingredients + (id ? '/' + id : ''), { method, body });
