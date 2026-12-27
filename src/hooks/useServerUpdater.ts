import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { fetchServerUpdater, updateServer, updaterBase } from "../services/serverUpdater";
import type { ServerUpdater } from "../types/updates";

const CHECK_EVERY_MS = 60 * 60_000;

export function useServerUpdater(isNative: boolean) {
  const { subsonicConfig, isOffline } = useAuth();
  const [server, setServer] = useState<ServerUpdater | null>(null);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const config = isOffline ? null : subsonicConfig;

  const check = useCallback(
    async (refresh = false) => {
      const status = config && (await fetchServerUpdater(updaterBase(config, isNative), config, refresh));
      setServer(status);
      return status;
    },
    [config, isNative]
  );

  useEffect(() => {
    void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [check]);

  const update = useCallback(async () => {
    if (!config) return;
    setUpdating(true);
    setError(null);
    try {
      setServer(await updateServer(updaterBase(config, isNative), config));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The server could not be updated.");
      await check();
    }
    setUpdating(false);
  }, [config, isNative, check]);

  return { server, updating, error, check, update };
}
