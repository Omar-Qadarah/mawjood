import client from './api';

export async function listPharmacyMedicines(url, filters, signal) {
    const { data } = await client.get(url, { params: filters, signal });
    return data;
}

export async function searchPharmacies(url, filters, signal) {
    const { data } = await client.post(url, filters, {
        signal,
        headers: { 'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content },
    });
    return data;
}
