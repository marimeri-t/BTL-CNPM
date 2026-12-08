import React, { createContext, useContext, useState } from 'react';
import { AuthState, Role } from './types';

interface AuthContextValue extends AuthState {
  setAuth: (token: string, userId: string, role: Role, fullName?: string, email?: string) => void;
  clearAuth: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [auth, setAuthState] = useState<AuthState>(() => {
    try {
      const saved = sessionStorage.getItem('smartmove-auth');
      return saved ? JSON.parse(saved) as AuthState : { token: null, userId: null, role: null };
    } catch {
      return { token: null, userId: null, role: null };
    }
  });

  const setAuth = (token: string, userId: string, role: Role, fullName?: string, email?: string) => {
    const next = { token, userId, role, fullName: fullName ?? null, email: email ?? null };
    setAuthState(next);
    sessionStorage.setItem('smartmove-auth', JSON.stringify(next));
  };

  const clearAuth = () => {
    setAuthState({ token: null, userId: null, role: null });
    sessionStorage.removeItem('smartmove-auth');
  };

  return <AuthContext.Provider value={{ ...auth, setAuth, clearAuth }}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
