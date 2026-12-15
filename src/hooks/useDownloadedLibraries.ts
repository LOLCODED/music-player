import { useEffect, useMemo, useSyncExternalStore } from "react";
import { downloadsAvailable } from "../services/DownloadsPlugin";
import { offlineStore } from "../services/offlineStore";
import { downloadedLibraries } from "../utils/offlineSelectors";

/** Every account with music on this device, read without signing in. */
export function useDownloadedLibraries() {
  const state = useSyncExternalStore(offlineStore.subscribe, offlineStore.getSnapshot);
  useEffect(() => {
    if (downloadsAvailable()) offlineStore.load().catch(() => {});
  }, []);
  const libraries = useMemo(() => downloadedLibraries(state), [state]);
  return { state, libraries };
}
