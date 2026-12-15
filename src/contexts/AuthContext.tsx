import React, {
  createContext,
  useState,
  useEffect,
  useContext,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { API_VERSION, APP_NAME, SubsonicConfig } from "../config/subsonic";
import {
  type SubsonicService,
  createSubsonicService,
} from "../services/SubsonicService";
import { withTokenAuth } from "../services/SubsonicBase";
import { createOfflineSubsonicService } from "../services/OfflineSubsonicService";
import { downloadsAvailable } from "../services/DownloadsPlugin";
import { offlineStore } from "../services/offlineStore";
import { connectionKey } from "../utils/connectionKey";

const CONFIG_STORAGE_KEY = "subsonicConfig";
// With downloads to fall back on, don't keep a traveller waiting on a server that's off.
const OFFLINE_PING_TIMEOUT_MS = 6000;

interface AuthContextType {
  isAuthenticated: boolean;
  subsonicConfig: SubsonicConfig | null;
  subsonicService: SubsonicService | null;
  // Signed in, but serving downloaded music because the server can't be reached.
  isOffline: boolean;
  // Tries the server again; resolves true once back online.
  reconnect: () => Promise<boolean>;
  // Switches to downloaded music after the server stopped responding mid-session.
  goOffline: () => void;
  // False when opened offline without credentials: signing in is the way back.
  canReconnect: boolean;
  // Opens an account's downloads without signing in, e.g. after logging out.
  openOffline: (serverUrl: string, username: string) => void;
  login: (config: SubsonicConfig, rememberMe?: boolean) => Promise<boolean>;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

function pingWithin(service: SubsonicService, timeoutMs: number): Promise<boolean> {
  return Promise.race([
    service.ping(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Server unreachable")), timeoutMs)
    ),
  ]);
}

function offlineServiceFor(config: SubsonicConfig): SubsonicService {
  return createOfflineSubsonicService(connectionKey(config.serverUrl, config.username));
}

async function hasDownloads(config: SubsonicConfig): Promise<boolean> {
  await offlineStore.load().catch(() => {});
  const library = offlineStore.getSnapshot().index.libraries[connectionKey(config.serverUrl, config.username)];
  return Object.keys(library?.songs ?? {}).length > 0;
}

function storeConfig(config: SubsonicConfig, rememberMe: boolean): void {
  clearStoredConfig();
  (rememberMe ? localStorage : sessionStorage).setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
}

function clearStoredConfig(): void {
  localStorage.removeItem(CONFIG_STORAGE_KEY);
  sessionStorage.removeItem(CONFIG_STORAGE_KEY);
}

// sessionStorage first: it holds the current tab's session when the user
// opted out of "remember me".
function readStoredConfig(): { config: SubsonicConfig; storage: Storage } | null {
  for (const storage of [sessionStorage, localStorage]) {
    const raw = storage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) continue;
    try {
      return { config: JSON.parse(raw) as SubsonicConfig, storage };
    } catch {
      storage.removeItem(CONFIG_STORAGE_KEY);
    }
  }
  return null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [subsonicConfig, setSubsonicConfig] = useState<SubsonicConfig | null>(
    null
  );
  const [subsonicService, setSubsonicService] =
    useState<SubsonicService | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [canReconnect, setCanReconnect] = useState(true);
  // The real server, kept while offline so reconnecting can switch back to it.
  const onlineServiceRef = useRef<SubsonicService | null>(null);

  const startOnline = useCallback((config: SubsonicConfig, service: SubsonicService) => {
    onlineServiceRef.current = service;
    setSubsonicConfig(config);
    setSubsonicService(service);
    setIsOffline(false);
    setCanReconnect(true);
    setIsAuthenticated(true);
  }, []);

  const startOffline = useCallback((config: SubsonicConfig, onlineService: SubsonicService | null) => {
    onlineServiceRef.current = onlineService;
    setSubsonicConfig(config);
    setSubsonicService(offlineServiceFor(config));
    setIsOffline(true);
    setCanReconnect(!!onlineService);
    setIsAuthenticated(true);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const initAuth = async () => {
      const stored = readStoredConfig();
      if (!stored) return;

      let config: SubsonicConfig;
      try {
        config = withTokenAuth(stored.config);
      } catch {
        // Stored config has no usable credentials (legacy format) — discard it.
        stored.storage.removeItem(CONFIG_STORAGE_KEY);
        return;
      }

      const service = createSubsonicService(config);
      const canGoOffline = downloadsAvailable();
      try {
        const valid = await (canGoOffline ? pingWithin(service, OFFLINE_PING_TIMEOUT_MS) : service.ping());
        if (cancelled) return;
        if (valid) {
          // Rewrite storage so legacy password-bearing configs get migrated
          // to the token+salt format.
          stored.storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
          startOnline(config, service);
        } else {
          clearStoredConfig();
        }
      } catch (error) {
        // Network/timeout failure: keep stored credentials so a later reload
        // can retry. With downloads, open them instead of the login page.
        console.error("Could not reach server during auth init:", error);
        if (cancelled || !canGoOffline) return;
        await offlineStore.load().catch(() => {});
        if (!cancelled) startOffline(config, service);
      }
    };

    initAuth().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [startOnline, startOffline]);

  const login = useCallback(
    async (config: SubsonicConfig, rememberMe: boolean = false): Promise<boolean> => {
      let authConfig: SubsonicConfig;
      try {
        authConfig = withTokenAuth(config);
      } catch (error) {
        console.error("Login error:", error);
        return false;
      }
      const service = createSubsonicService(authConfig);
      const canGoOffline = downloadsAvailable();
      try {
        const success = await (canGoOffline ? pingWithin(service, OFFLINE_PING_TIMEOUT_MS) : service.ping());
        if (!success) return false;
        storeConfig(authConfig, rememberMe);
        startOnline(authConfig, service);
        return true;
      } catch (error) {
        // Server unreachable: with this account's music downloaded, open that.
        console.error("Login error:", error);
        if (!canGoOffline || !(await hasDownloads(authConfig))) return false;
        storeConfig(authConfig, rememberMe);
        startOffline(authConfig, service);
        return true;
      }
    },
    [startOnline, startOffline]
  );

  const openOffline = useCallback(
    (serverUrl: string, username: string) =>
      startOffline({ serverUrl, username, appName: APP_NAME, apiVersion: API_VERSION }, null),
    [startOffline]
  );

  const reconnect = useCallback(async () => {
    const service = onlineServiceRef.current;
    if (!isOffline) return true;
    if (!service) return false;
    const reachable = await pingWithin(service, OFFLINE_PING_TIMEOUT_MS).catch(() => false);
    if (reachable) {
      setSubsonicService(service);
      setIsOffline(false);
    }
    return reachable;
  }, [isOffline]);

  const goOffline = useCallback(() => {
    if (isOffline || !subsonicConfig || !downloadsAvailable()) return;
    setSubsonicService(offlineServiceFor(subsonicConfig));
    setIsOffline(true);
  }, [isOffline, subsonicConfig]);

  const logout = useCallback(() => {
    clearStoredConfig();
    onlineServiceRef.current = null;
    setIsOffline(false);
    setCanReconnect(true);
    setIsAuthenticated(false);
    setSubsonicConfig(null);
    setSubsonicService(null);
  }, []);

  const value = useMemo(
    () => ({
      isAuthenticated,
      subsonicConfig,
      subsonicService,
      isOffline,
      reconnect,
      goOffline,
      canReconnect,
      openOffline,
      login,
      logout,
      loading,
    }),
    [
      isAuthenticated, subsonicConfig, subsonicService, isOffline, reconnect, goOffline,
      canReconnect, openOffline, login, logout, loading,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;
