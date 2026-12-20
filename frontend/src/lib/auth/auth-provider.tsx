"use client";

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
import { authApi } from "@/lib/api/auth";
import { ApiError, request, type RequestOptions } from "@/lib/api/client";
import type { Me, SessionResponse } from "@/lib/api/types";

/**
 * Session handling for the web app (ADR 0003).
 *
 * - The access token lives only in memory (this module), never in localStorage or a
 *   readable cookie, so an XSS payload can't take it away to use later.
 * - The refresh token is an HttpOnly cookie that only the API can read. After a reload
 *   the app calls /auth/refresh to get a new access token.
 * - The backend rotates the refresh token on every use and treats a reused old token as
 *   theft (it revokes the whole session). So two refresh calls must never run at the
 *   same time: in this tab a shared promise prevents it, and across tabs a Web Lock does.
 */

type Status = "loading" | "signedOut" | "signedIn";

interface AuthContextValue {
  status: Status;
  user: Me | null;
  /** Store a session returned by the 2FA step and load the user. */
  startSession: (session: SessionResponse) => Promise<Me>;
  signOut: () => Promise<void>;
  /** Call the API with the access token, refreshing it once on a 401. */
  authRequest: <T>(path: string, options?: RequestOptions) => Promise<T>;
  reloadUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Refresh this long before the access token expires. */
const REFRESH_MARGIN_SECONDS = 60;

let refreshInFlight: Promise<SessionResponse | null> | null = null;

/** One refresh at a time. Resolves to null when there is no valid session. */
function refreshSession(): Promise<SessionResponse | null> {
  refreshInFlight ??= (async () => {
    const run = async () => {
      try {
        return await authApi.refresh();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    };
    try {
      // Web Locks: Safari 15.4+, Chrome 69+, Firefox 96+.
      if (typeof navigator !== "undefined" && navigator.locks) {
        return await navigator.locks.request("cyberhunt-refresh", run);
      }
      return await run();
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<Me | null>(null);
  const accessToken = useRef<string | null>(null);
  /** When the next silent refresh is due (ms since epoch), or null when signed out. */
  const [refreshAt, setRefreshAt] = useState<number | null>(null);

  const clear = useCallback(() => {
    accessToken.current = null;
    setRefreshAt(null);
    setUser(null);
    setStatus("signedOut");
  }, []);

  const applySession = useCallback((session: SessionResponse) => {
    accessToken.current = session.accessToken;
    const seconds = Math.max(session.expiresIn - REFRESH_MARGIN_SECONDS, 10);
    setRefreshAt(Date.now() + seconds * 1000);
  }, []);

  // Get a new access token shortly before the current one expires.
  useEffect(() => {
    if (refreshAt === null) return;
    const timer = setTimeout(
      async () => {
        const session = await refreshSession().catch(() => null);
        if (session) applySession(session);
        else clear();
      },
      Math.max(refreshAt - Date.now(), 0),
    );
    return () => clearTimeout(timer);
  }, [refreshAt, applySession, clear]);

  const loadUser = useCallback(async (): Promise<Me> => {
    const me = await authApi.me(accessToken.current!);
    setUser(me);
    setStatus("signedIn");
    return me;
  }, []);

  const startSession = useCallback(
    async (session: SessionResponse) => {
      applySession(session);
      return loadUser();
    },
    [applySession, loadUser],
  );

  // After a reload, restore the session from the refresh cookie.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const session = await refreshSession();
        if (cancelled) return;
        if (!session) return clear();
        applySession(session);
        await loadUser();
      } catch {
        if (!cancelled) clear();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applySession, clear, loadUser]);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clear();
    }
  }, [clear]);

  const authRequest = useCallback(
    async <T,>(path: string, options: RequestOptions = {}): Promise<T> => {
      try {
        return await request<T>(path, {
          ...options,
          accessToken: accessToken.current,
        });
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 401) throw err;
        const session = await refreshSession();
        if (!session) {
          clear();
          throw err;
        }
        applySession(session);
        return request<T>(path, { ...options, accessToken: session.accessToken });
      }
    },
    [applySession, clear],
  );

  const reloadUser = useCallback(async () => {
    const me = await authRequest<Me>("/api/auth/me");
    setUser(me);
  }, [authRequest]);

  const value = useMemo(
    () => ({ status, user, startSession, signOut, authRequest, reloadUser }),
    [status, user, startSession, signOut, authRequest, reloadUser],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
