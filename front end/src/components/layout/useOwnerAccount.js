import { getSession } from '../../services/auth.js';
import { useEffect } from 'react';

export default function useOwnerAccount({ live, setAccount, accountRevision }) {
    useEffect(() => {
        if (!live) return;
        const controller = new AbortController();
        getSession(controller.signal).then(({ data }) => {
            if (!controller.signal.aborted) setAccount({ user: data });
        }).catch(() => {
            if (!controller.signal.aborted) setAccount({ error: true });
        });
        return () => controller.abort();
    }, [live, accountRevision]);
}
