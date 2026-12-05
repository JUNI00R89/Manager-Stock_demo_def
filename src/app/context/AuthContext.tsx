import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { clearSessionExpiry } from '../utils/sessionExpiry';
import { authService, OFFLINE_CACHE_KEYS, type AuthUser } from '../services/dataService';
import { clearSavedReads } from '../services/savedReads';

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<AuthUser | null>;
  register: (email: string, password: string, name: string, acceptTerms?: boolean) => Promise<AuthUser | null>;
  acceptTerms: (version: string) => Promise<void>;
  logout: () => void;
  updateSubscription: (subscription: 'basic' | 'premium') => void;
  saveHiddenNav: (hiddenNav: string[]) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const TOKEN_KEY = 'manager_stock_auth_token';
// Copia del usuario para no cerrar la sesión si la app abre sin internet (el POS puede vender sin conexión).
const USER_KEY = 'manager_stock_auth_user';
const clearOfflineCopies = () => {
  localStorage.removeItem(USER_KEY);
  Object.values(OFFLINE_CACHE_KEYS).forEach(key => localStorage.removeItem(key));
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    authService
      .me()
      .then(currentUser => {
        localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
        if (active) setUser(currentUser);
      })
      .catch(error => {
        const cached = localStorage.getItem(USER_KEY);
        if (error instanceof TypeError && cached) {
          if (active) setUser(JSON.parse(cached) as AuthUser);
          return;
        }
        localStorage.removeItem(TOKEN_KEY);
        clearOfflineCopies();
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const establishSession = (token: string, nextUser: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, token);
    clearOfflineCopies();
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
    // Never reuse another account's locally cached business configuration.
    localStorage.removeItem('businessConfig');
  };

  const login = async (email: string, password: string, remember = false): Promise<AuthUser | null> => {
    const response = await authService.login(email, password, remember);
    establishSession(response.access_token, response.user);
    return response.user;
  };

  const register = async (
    email: string,
    password: string,
    name: string,
    acceptTerms = false,
  ): Promise<AuthUser | null> => {
    const response = await authService.register(name, email, password, acceptTerms);
    establishSession(response.access_token, response.user);
    return response.user;
  };

  const acceptTerms = async (version: string) => {
    const updated = await authService.acceptTerms(version);
    setUser(current =>
      current ? { ...current, termsAcceptedAt: updated.termsAcceptedAt, termsVersion: updated.termsVersion } : current,
    );
  };

  const logout = () => {
    // Clear the browser session immediately; revoke the server session best-effort.
    void authService.logout().catch(() => undefined);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('businessConfig');
    clearOfflineCopies();
    void clearSavedReads();
    clearSessionExpiry();
    setUser(null);
  };

  const updateSubscription = (subscription: 'basic' | 'premium') => {
    if (user) setUser({ ...user, subscription });
  };

  const saveHiddenNav = async (hiddenNav: string[]) => {
    const updated = await authService.saveHiddenNav(hiddenNav);
    setUser(current => (current ? { ...current, hiddenNav: updated.hiddenNav ?? [] } : current));
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, acceptTerms, logout, updateSubscription, saveHiddenNav }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
