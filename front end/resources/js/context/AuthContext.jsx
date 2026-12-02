import { createContext, useContext, useEffect, useState } from 'react';
import client from '../services/api';
import { getSession, signIn, signOut } from '../services/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children, adminOnly = false, checkSession = true }) {
    const [user, setUser] = useState(() => checkSession ? undefined : null);
    const [sessionExpired, setSessionExpired] = useState(false);

    useEffect(() => {
        if (!checkSession) return;
        const request = new AbortController();
        getSession(request.signal).then(({ data }) => {
            if (!request.signal.aborted) setUser(adminOnly && data.platform_role !== 'admin' ? null : data);
        }).catch(() => { if (!request.signal.aborted) setUser(null); });
        return () => request.abort();
    }, [adminOnly, checkSession]);

    useEffect(() => {
        if (!user) return;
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
        const account = await signIn(credentials);
        if (adminOnly && account.platform_role !== 'admin') {
            await signOut();
            throw new Error('An administrator account is required.');
        }

        setSessionExpired(false);
        setUser(account);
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
