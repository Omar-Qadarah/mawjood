import { useEffect, useRef, useState } from 'react';
import { request } from '../services/laravel';

export function useMapAddress() {
    const pending = useRef(null);
    const [status, setStatus] = useState('idle');
    useEffect(() => () => pending.current?.abort(), []);

    function clear() {
        pending.current?.abort();
        setStatus('idle');
    }

    async function lookup(position, language, onAddress) {
        pending.current?.abort();
        const controller = new AbortController();
        pending.current = controller;
        setStatus('loading');
        try {
            const { data } = await request('/places/reverse', {
                query: { ...position, lang: language },
                signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            if (data && Object.values(data).some(Boolean)) {
                onAddress(data);
                setStatus('found');
            } else {
                onAddress({});
                setStatus('missing');
            }
        } catch {
            if (!controller.signal.aborted) setStatus('unavailable');
        }
    }

    return { lookup, clear, status };
}

export function mapFieldUpdates(form, names, previous) {
    const fields = names.map(name => {
        const input = form?.elements.namedItem(name);
        return [name, input, input?.value];
    });
    return address => {
        for (const [name, input, original] of fields) {
            if (!input || !input.isConnected || input.value !== original) continue;
            const value = address[name];
            if (value || (previous[name] !== undefined && original === previous[name])) {
                input.value = value || '';
                previous[name] = input.value;
            }
        }
    };
}
