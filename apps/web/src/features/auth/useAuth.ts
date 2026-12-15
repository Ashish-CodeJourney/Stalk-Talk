import { useCallback, useEffect, useState } from "react";
import { endSession, refreshSession } from "./session.api.js";

const STORAGE_KEY = "accessToken";
const REFRESH_LEAD_MS = 60_000;

const expiryOf = (token: string): number | undefined => {
  try {
    const payload = token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload)) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : undefined;
  } catch {
    return undefined;
  }
};

export const useAuth = () => {
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem(STORAGE_KEY));
  const [isRestoring, setIsRestoring] = useState(() => sessionStorage.getItem(STORAGE_KEY) === null);

  const login = useCallback((newToken: string) => {
    sessionStorage.setItem(STORAGE_KEY, newToken);
    setToken(newToken);
  }, []);

  const clear = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setToken(null);
  }, []);

  const logout = useCallback(() => {
    endSession().catch(() => undefined);
    clear();
  }, [clear]);

  useEffect(() => {
    if (!isRestoring) return;
    refreshSession()
      .then(login)
      .catch(() => undefined)
      .finally(() => setIsRestoring(false));
  }, [isRestoring, login]);

  useEffect(() => {
    const expiresAt = token ? expiryOf(token) : undefined;
    if (expiresAt === undefined) return;
    const timer = setTimeout(
      () => refreshSession().then(login).catch(clear),
      Math.max(0, expiresAt - REFRESH_LEAD_MS - Date.now())
    );
    return () => clearTimeout(timer);
  }, [token, login, clear]);

  return { token, isAuthenticated: token !== null, isRestoring, login, logout };
};
