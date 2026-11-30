import React, { createContext, useContext, useState } from 'react';
import { AuthState, Role } from './types';

interface AuthContextValue extends AuthState {
  setAuth: (token: string, userId: string, role: Role) => void;
  clearAuth: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [auth, setAuthState] = useState<AuthState>({ token: null, userId: null, role: null });

  const setAuth = (token: string, userId: string, role: Role) => {
    setAuthState({ token, userId, role });
  };

  const clearAuth = () => {
    setAuthState({ token: null, userId: null, role: null });
  };

  return <AuthContext.Provider value={{ ...auth, setAuth, clearAuth }}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
