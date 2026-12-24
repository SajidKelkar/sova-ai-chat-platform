import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import { getProfile, normalizeProfile, type UserProfile } from '@/api/auth';
import { ApiError, isAuthError } from '@/api/client';

// 'checking' is the state before the first session check finishes, so the UI does not
// flash the logged-out screen for a returning user.
type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: UserProfile | null;
  status: AuthStatus;
  isAuthenticated: boolean;
  authError: string | null;
  checkAuth: () => Promise<boolean>;
  /** Quietly re-reads the profile (for example the usage meter). Never changes login state. */
  refreshUser: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
  logoutFrontend: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// The free-tier backend can take a while to wake up. Retry temporary failures a couple of
// times so a returning user is not shown as logged out just because the server was asleep.
const MAX_SESSION_CHECK_RETRIES = 2;

function isTemporaryFailure(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status >= 500);
}

function wait(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [authError, setAuthError] = useState<string | null>(null);

  const checkAuth = useCallback(async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const data = await getProfile();
        const profile = normalizeProfile(data);

        if (profile && (profile._id || profile.id || profile.email)) {
          setUser(profile);
          setStatus('authenticated');
          setAuthError(null);
          return true;
        }

        setUser(null);
        setStatus('unauthenticated');
        setAuthError(null);
        return false;
      } catch (err) {
        if (attempt < MAX_SESSION_CHECK_RETRIES && isTemporaryFailure(err)) {
          await wait(1500 * (attempt + 1));
          continue;
        }

        setUser(null);
        setStatus('unauthenticated');
        setAuthError(
          isAuthError(err)
            ? null
            : err instanceof Error
              ? err.message
              : 'Unable to verify your session. Please try again.',
        );
        return false;
      }
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const profile = normalizeProfile(await getProfile());
      // Only update a user who is still signed in. If they logged out while this request was
      // running, `prev` is null and nothing is restored.
      setUser((prev) => (prev && profile ? { ...prev, ...profile } : prev));
    } catch {
      // Not important enough to bother the user with an error.
    }
  }, []);

  const logoutFrontend = useCallback(() => {
    setUser(null);
    setStatus('unauthenticated');
    setAuthError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, status, isAuthenticated: status === 'authenticated', authError, checkAuth, refreshUser, setUser, logoutFrontend }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
