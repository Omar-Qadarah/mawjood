import { readCatalog } from './catalogStartup';
import { createApi } from '@reduxjs/toolkit/query/react';
import { request } from '../services/laravel';
import { registerApi, store } from './store';

async function axiosQuery({ path, query }, { signal }) {
    try {
        const response = path === '/medicines/catalog'
            ? readCatalog(query, signal)
            : request(path, { query, signal });
        return { data: await response };
    } catch (error) {
        return { error: { status: error.status ?? 0, code: error.code, message: error.message } };
    }
}

// Only public reads. A fresh subscription always checks the server.
export const publicApi = createApi({
    reducerPath: 'publicApi',
    baseQuery: axiosQuery,
    keepUnusedDataFor: 0,
    refetchOnMountOrArgChange: true,
    endpoints: build => ({
        catalog: build.query({
            query: query => ({ path: '/medicines/catalog', query }),
        }),
        insurers: build.query({
            query: () => ({ path: '/insurance-companies' }),
        }),
    }),
});

registerApi(publicApi);

export async function readInsurers(signal) {
    signal?.throwIfAborted();
    const read = store.dispatch(publicApi.endpoints.insurers.initiate(undefined, { forceRefetch: true }));
    const release = () => read.unsubscribe();
    signal?.addEventListener('abort', release, { once: true });
    try {
        const result = await read.unwrap();
        signal?.throwIfAborted();
        return result.data;
    } finally {
        signal?.removeEventListener('abort', release);
        if (!signal?.aborted) release();
    }
}
