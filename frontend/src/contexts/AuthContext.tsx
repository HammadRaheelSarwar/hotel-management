import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiRequest, getAuthToken, setAuthToken } from '@/services/api';
import { DEMO_PERSONA_BY_ROLE } from '@/data/demoAccounts';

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

const PREVIEW_TOKEN_PREFIX = 'gh_demo_preview:';

function buildPreviewSession(roleSlug: string): UserSession | null {
  const persona = DEMO_PERSONA_BY_ROLE.get(roleSlug);
  if (!persona) return null;
  return {
    id: `preview-${persona.role_slug}`,
    email: persona.email,
    fullName: persona.full_name,
    hotelId: 'preview-hotel',
    roles: [persona.role_slug],
    permissions: persona.permissions,
    guestId: persona.role_slug === 'guest' ? 'preview-guest' : null,
    employeeId: persona.role_slug !== 'guest' ? `preview-emp-${persona.role_slug}` : null,
    profile: { previewMode: true },
  };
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
    if (token.startsWith(PREVIEW_TOKEN_PREFIX)) {
      const roleSlug = token.slice(PREVIEW_TOKEN_PREFIX.length);
      const preview = buildPreviewSession(roleSlug);
      if (preview) {
        setUser(preview);
        setLoading(false);
        return;
      }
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
    try {
      const data = await apiRequest<{ token: string; user: UserSession }>('/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ roleSlug }),
      });
      setAuthToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        throw err;
      }
      const preview = buildPreviewSession(roleSlug);
      if (preview) {
        setAuthToken(`${PREVIEW_TOKEN_PREFIX}${roleSlug}`);
        setUser(preview);
        return preview;
      }
      throw err;
    }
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
