import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Language } from '@/lib/i18n';
import {
  fetchClients,
  fetchCurrentUser,
  fetchMyAgency,
  type Agency,
  type AuthUser,
  type Client,
} from '@/services/api';
import { logout as clearAuthTokens } from '@/services/auth';

/** Key for persisting selected client across reloads */
const SELECTED_CLIENT_STORAGE_KEY = 'nervia_selected_client_id';

/**
 * Global app context: active agency, active client, and client list.
 * Single source of truth for header, Clients page, Campaigns page, and campaign creation.
 */
export type AppContextType = {
  language: Language;
  setLanguage: (lang: Language) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
  selectedAgencyId: string | null;
  setSelectedAgencyId: (id: string | null) => void;
  selectedClientId: string | null;
  setSelectedClientId: (id: string | null) => void;
  isAuthenticated: boolean;
  setIsAuthenticated: (value: boolean) => void;
  /** Clear tokens and set unauthenticated; ProtectedRoute will redirect to /login */
  logout: () => void;

  agency: Agency | null;
  clients: Client[];
  isAgencyLoading: boolean;
  isClientsLoading: boolean;
  agencyError: string | null;
  clientsError: string | null;

  /** Logged-in user (GET /auth/me); email is the one used at sign-up / login. */
  currentUser: AuthUser | null;
  isCurrentUserLoading: boolean;
  currentUserError: string | null;
};

const AppContext = createContext<AppContextType | undefined>(undefined);
const THEME_STORAGE_KEY = 'nervia_theme';

function getStoredClientId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(SELECTED_CLIENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredClientId(id: string | null): void {
  try {
    if (id) localStorage.setItem(SELECTED_CLIENT_STORAGE_KEY, id);
    else localStorage.removeItem(SELECTED_CLIENT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function getStoredTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const [language, setLanguage] = useState<Language>('en');
  const [theme, setTheme] = useState<'light' | 'dark'>(getStoredTheme);
  const [selectedAgencyId, setSelectedAgencyId] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(getStoredClientId);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return !!(localStorage.getItem('access_token') || localStorage.getItem('token'));
  });

  const agencyQuery = useQuery({
    queryKey: ['agency', 'me'],
    queryFn: fetchMyAgency,
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const clientsQuery = useQuery({
    queryKey: ['clients'],
    queryFn: fetchClients,
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
    retry: 1,
  });

  const currentUserQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: fetchCurrentUser,
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  // Reset selection on logout and clear persisted client
  useEffect(() => {
    if (!isAuthenticated) {
      setSelectedAgencyId(null);
      setSelectedClientId(null);
      setStoredClientId(null);
    }
  }, [isAuthenticated]);

  // Keep active agency in sync with backend
  useEffect(() => {
    if (agencyQuery.data?.id) {
      setSelectedAgencyId(agencyQuery.data.id);
    }
  }, [agencyQuery.data?.id]);

  // Sync selected client with backend list. Active client fallback when list changes (e.g. after edit/archive):
  // - List empty (e.g. last client archived) → clear selection and storage → header shows "No client selected".
  // - List has items but current selection not in list (e.g. selected client archived) → switch to first available client.
  // - Selection stays valid → no change. Persist effect below saves the current selection so it survives reload.
  useEffect(() => {
    // Wait for the clients query to resolve before applying selection fallback logic.
    // Otherwise, a temporary "undefined" during refresh would clear persisted selection.
    if (!Array.isArray(clientsQuery.data)) return;
    const list = clientsQuery.data;
    if (list.length === 0) {
      setSelectedClientId(null);
      setStoredClientId(null);
      return;
    }
    const selectionValid = selectedClientId && list.some((c) => c.id === selectedClientId);
    if (!selectionValid) {
      setSelectedClientId(list[0].id);
    }
  }, [clientsQuery.data, selectedClientId]);

  // Persist selected client so it survives page reload
  useEffect(() => {
    if (selectedClientId) setStoredClientId(selectedClientId);
    else setStoredClientId(null);
  }, [selectedClientId]);

  // Apply and persist app theme globally.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const value = useMemo<AppContextType>(
    () => ({
      language,
      setLanguage,
      theme,
      setTheme,
      toggleTheme: () => setTheme((current) => (current === 'dark' ? 'light' : 'dark')),
      selectedAgencyId,
      setSelectedAgencyId,
      selectedClientId,
      setSelectedClientId,
      isAuthenticated,
      setIsAuthenticated,
      logout: () => {
        clearAuthTokens();
        // Prevent showing the previous user's agency/clients after signing in as someone else (TanStack Query cache).
        queryClient.clear();
        setIsAuthenticated(false);
      },

      agency: agencyQuery.data ?? null,
      clients: clientsQuery.data ?? [],
      isAgencyLoading: agencyQuery.isLoading,
      isClientsLoading: clientsQuery.isLoading,
      agencyError: agencyQuery.error ? (agencyQuery.error as Error).message : null,
      clientsError: clientsQuery.error ? (clientsQuery.error as Error).message : null,

      currentUser: currentUserQuery.data ?? null,
      isCurrentUserLoading: currentUserQuery.isLoading,
      currentUserError: currentUserQuery.error ? (currentUserQuery.error as Error).message : null,
    }),
    [
      language,
      theme,
      selectedAgencyId,
      selectedClientId,
      isAuthenticated,
      agencyQuery.data,
      agencyQuery.isLoading,
      agencyQuery.error,
      clientsQuery.data,
      clientsQuery.isLoading,
      clientsQuery.error,
      currentUserQuery.data,
      currentUserQuery.isLoading,
      currentUserQuery.error,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
};
