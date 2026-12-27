import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest } from '../api/client';
import type { AuthUser } from '../api/types';
import { useRealtimeEvents } from '../hooks/useRealtimeEvents';
import {
  clearAuthSession,
  getStoredToken,
  getStoredUser,
  saveAuthSession,
  updateStoredUser,
} from '../utils/storage';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  loginWithToken: (token: string, user: AuthUser, remember?: boolean) => void;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  async function refreshMe() {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{ user: AuthUser }>('/me');
      const freshUser = res.data?.user ?? null;
      setUser(freshUser);
      if (freshUser) {
        updateStoredUser(freshUser);
      }
    } catch {
      clearAuthSession();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshMe();
  }, []);

  useRealtimeEvents(
    ['order_updated', 'payout_updated', 'merchant_updated'],
    () => {
      if (getStoredToken()) {
        void refreshMe();
      }
    },
    Boolean(user)
  );

  function loginWithToken(token: string, loggedInUser: AuthUser, remember = false) {
    saveAuthSession(token, loggedInUser, { remember });
    setUser(loggedInUser);
  }

  async function logout() {
    try {
      if (getStoredToken()) {
        await apiRequest('/logout', { method: 'POST' });
      }
    } catch {
      // Tetap bersihkan sesi lokal
    } finally {
      clearAuthSession();
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, loginWithToken, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
