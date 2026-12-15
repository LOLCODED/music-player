import { useCallback, useEffect, useRef } from "react";
import { App } from "@capacitor/app";
import { Network } from "@capacitor/network";
import { useAuth } from "../contexts/AuthContext";
import { useDownloads } from "../contexts/DownloadsContext";
import { offlineStore } from "../services/offlineStore";

function hasDownloads(connection: string | null): boolean {
  const library = connection ? offlineStore.getSnapshot().index.libraries[connection] : undefined;
  return !!library && Object.keys(library.songs).length > 0;
}

/**
 * Moves between the server and downloaded music on its own: whenever the app
 * comes back to the foreground or the network changes, it reconnects when
 * offline, and falls back to downloads when the server has gone away.
 */
export function useServerReachability() {
  const { subsonicService, isOffline, reconnect, goOffline } = useAuth();
  const { available, connection } = useDownloads();
  const checkingRef = useRef(false);

  const check = useCallback(
    async (networkUp = true) => {
      if (!available || checkingRef.current) return;
      checkingRef.current = true;
      try {
        if (isOffline) {
          if (networkUp) await reconnect();
        } else if (hasDownloads(connection)) {
          if (!networkUp) goOffline();
          // ping() throws only when the server can't be reached at all.
          else await subsonicService?.ping().catch(() => goOffline());
        }
      } finally {
        checkingRef.current = false;
      }
    },
    [available, isOffline, reconnect, goOffline, subsonicService, connection]
  );

  const checkRef = useRef(check);
  useEffect(() => {
    checkRef.current = check;
  });

  useEffect(() => {
    if (!available) return;
    const handles = [
      App.addListener("appStateChange", ({ isActive }) => {
        if (isActive) void checkRef.current();
      }),
      Network.addListener("networkStatusChange", ({ connected }) => void checkRef.current(connected)),
    ];
    return () => handles.forEach((handle) => void handle.then((h) => h.remove()).catch(() => {}));
  }, [available]);

  return check;
}
