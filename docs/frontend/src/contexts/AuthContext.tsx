import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, requestJson, setCsrfToken } from "../services/api";

type AuthUser = { user_id: number; username: string };
type AuthResponse = {
  user: AuthUser;
  csrf_token: string;
  expires_at: string;
};

type AuthContextValue = {
  status: "loading" | "authenticated" | "unauthenticated";
  user: AuthUser | null;
  error: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const expiryTimer = useRef<number | null>(null);

  const clearSession = useCallback((message: string | null = null) => {
    if (expiryTimer.current !== null) {
      window.clearTimeout(expiryTimer.current);
      expiryTimer.current = null;
    }
    setCsrfToken(null);
    setUser(null);
    setStatus("unauthenticated");
    setError(message);
  }, []);

  const scheduleExpiration = useCallback((expiresAt: number) => {
    const expireWhenDue = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        clearSession("Your session expired. Please sign in again.");
      } else {
        expiryTimer.current = window.setTimeout(
          expireWhenDue,
          Math.min(remaining, 2_147_483_647),
        );
      }
    };
    expireWhenDue();
  }, [clearSession]);

  const restoreAuthenticatedSession = useCallback((session: AuthResponse): boolean => {
    const expiresAt = Date.parse(session.expires_at);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
    if (expiryTimer.current !== null) window.clearTimeout(expiryTimer.current);
    setCsrfToken(session.csrf_token);
    setUser(session.user);
    setStatus("authenticated");
    setError(null);
    scheduleExpiration(expiresAt);
    return true;
  }, [scheduleExpiration]);

  useEffect(() => {
    let active = true;
    void requestJson<AuthResponse>("/api/v1/auth/session")
      .then((session) => {
        if (!active) return;
        if (!restoreAuthenticatedSession(session)) {
          clearSession("The authentication service returned an expired or invalid session.");
        }
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          clearSession();
        } else {
          clearSession(
            requestError instanceof Error
              ? requestError.message
              : "Authentication service is unavailable.",
          );
        }
      });

    const expireSession = () => clearSession("Your session expired. Please sign in again.");
    window.addEventListener("wastewise:session-expired", expireSession);
    return () => {
      active = false;
      window.removeEventListener("wastewise:session-expired", expireSession);
    };
  }, [clearSession, restoreAuthenticatedSession]);

  const login = useCallback(async (username: string, password: string) => {
    setError(null);
    const session = await requestJson<AuthResponse>("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!restoreAuthenticatedSession(session)) {
      throw new ApiError("The authentication service returned an expired or invalid session.");
    }
  }, [restoreAuthenticatedSession]);

  const logout = useCallback(async () => {
    try {
      await requestJson<void>("/api/v1/auth/logout", { method: "POST" });
      clearSession();
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        clearSession();
        return;
      }
      throw requestError;
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ status, user, error, login, logout }),
    [status, user, error, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
