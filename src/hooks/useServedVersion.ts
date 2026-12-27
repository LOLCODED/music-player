import { useCallback, useEffect, useState } from "react";
import { fetchServedVersion } from "../services/updateFeed";
import { APP_VERSION } from "../utils/version";

const CHECK_EVERY_MS = 10 * 60_000;

/** The version the server hands out now, once it differs from the one this tab runs. */
export function useServedVersion(enabled: boolean) {
  const [tabVersion, setTabVersion] = useState<string | null>(null);

  const check = useCallback(async () => {
    if (!enabled) return;
    const served = await fetchServedVersion().catch(() => null);
    if (served) setTabVersion(served === APP_VERSION ? null : served);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const timer = window.setInterval(checkWhenVisible, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [enabled, check]);

  return { tabVersion, check };
}
