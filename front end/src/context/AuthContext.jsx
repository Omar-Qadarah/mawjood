import { createContext, useContext, useEffect, useState } from 'react';
import client from '../services/api';
import { getSession, signIn, signOut } from '../services/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children, checkSession = true, takeSession }) {
    const [user, setUser] = useState(() => checkSession ? undefined : null);
    const [sessionExpired, setSessionExpired] = useState(false);

    useEffect(() => {
        if (!checkSession || user !== undefined) return;
        const request = new AbortController();
        const load = () => (takeSession?.(window.mawjood.settings.accountId, request.signal)
            ?? getSession(request.signal)).then(({ data }) => {
            if (takeSession && String(data?.id) !== window.mawjood.settings.accountId) {
                if (!request.signal.aborted) window.location.reload();
                return;
            }
            if (!request.signal.aborted) setUser(data);
        }).catch(() => {
            if (!request.signal.aborted && !window.mawjood.settings.accountId) setUser(null);
        });
        load();
        window.addEventListener('mawjood:restored', load);
        window.addEventListener('online', load);
        return () => {
            request.abort();
            window.removeEventListener('mawjood:restored', load);
            window.removeEventListener('online', load);
        };
    }, [checkSession, user, takeSession]);

    useEffect(() => {
        if (!user || window.mawjood.settings.accountId) return;
        const interceptor = client.interceptors.response.use(undefined, (error) => {
            if (error.response?.status === 401) {
                setSessionExpired(true);
                setUser(null);
            }
            return Promise.reject(error);
        });
        return () => client.interceptors.response.eject(interceptor);
    }, [user]);

    async function login(credentials) {
        const { data, redirect_url: destination } = await signIn(credentials);
        setSessionExpired(false);
        setUser(data);

        return destination;
    }

    async function logout() {
        await signOut();
        setSessionExpired(false);
        setUser(null);
    }

    return <AuthContext.Provider value={{ user, setUser, sessionExpired, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    return useContext(AuthContext);
}
