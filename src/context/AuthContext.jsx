import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import apiService, { getSessionToken, setSessionToken } from '../services/api';

const AuthContext = createContext(null);

/**
 * Every visitor has an account: the first visit starts a private guest
 * session, which can later become a named account that keeps its chats and
 * documents.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);

  const startGuest = useCallback(async () => {
    const res = await apiService.startGuest();
    setSessionToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (getSessionToken()) {
          try {
            const me = await apiService.getMe();
            if (!cancelled) setUser(me.data);
            return;
          } catch {
            setSessionToken(null); // expired or from another server: start over
          }
        }
        if (!cancelled) await startGuest();
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [startGuest]);

  const finish = (res) => {
    setSessionToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const login = async (email, password) => finish(await apiService.login({ email, password }));
  const register = async (name, email, password) => finish(await apiService.register({ name, email, password }));
  const logout = async () => {
    setSessionToken(null);
    setUser(null);
    return startGuest();
  };

  return (
    <AuthContext.Provider value={{ user, ready, error, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
