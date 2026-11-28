import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getAuthToken, setAuthToken } from '@/services/api';

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  hotelId: string;
  roles: string[];
  permissions: string[];
  guestId?: string | null;
  employeeId?: string | null;
  profile?: Record<string, unknown>;
}

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserSession>;
  register: (payload: { fullName: string; email: string; password: string; phone: string; country?: string }) => Promise<UserSession>;
  demoLogin: (roleSlug: string) => Promise<UserSession>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  hasPermission: (...perms: string[]) => boolean;
  isStaff: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<UserSession>('/auth/me');
      setUser(data);
    } catch {
      setAuthToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const data = await apiRequest<{ token: string; user: UserSession }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    country?: string;
  }) => {
    const data = await apiRequest<{ token: string; user: UserSession }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const demoLogin = async (roleSlug: string) => {
    const data = await apiRequest<{ token: string; user: UserSession }>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ roleSlug }),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    setAuthToken(null);
    setUser(null);
  };

  const hasPermission = useCallback(
    (...perms: string[]) => {
      if (!user) return false;
      if (user.roles.includes('super_admin') || user.roles.includes('hotel_owner')) return true;
      return perms.some((p) => user.permissions.includes(p));
    },
    [user]
  );

  const isStaff = Boolean(user && user.roles.some((r) => r !== 'guest'));

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, demoLogin, logout, refreshUser, hasPermission, isStaff }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
