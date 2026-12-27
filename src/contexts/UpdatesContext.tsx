import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useDeviceUpdates } from "../hooks/useDeviceUpdates";
import { useServedVersion } from "../hooks/useServedVersion";
import { useServerUpdater } from "../hooks/useServerUpdater";
import { switchVersion } from "../services/deviceUpdater";
import { fetchPublishedRelease } from "../services/updateFeed";
import type { Release, UpdateAction, UpdatesState } from "../types/updates";
import { deviceName } from "../utils/deviceName";
import { APP_VERSION } from "../utils/version";

interface UpdatesContextType {
  state: UpdatesState;
  busy: boolean;
  error: string | null;
  checkNow: () => Promise<void>;
  run: (action: UpdateAction) => Promise<void>;
}

const IDLE: UpdatesContextType = {
  state: {
    version: APP_VERSION,
    isNative: false,
    deviceName: "This browser",
    tabVersion: null,
    device: { status: "current" },
    server: null,
    published: null,
  },
  busy: false,
  error: null,
  checkNow: async () => {},
  run: async () => {},
};

const UpdatesContext = createContext<UpdatesContextType>(IDLE);

export const useUpdates = () => useContext(UpdatesContext);

export const UpdatesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isNative = Capacitor.isNativePlatform();
  const { device, check: checkDevice } = useDeviceUpdates();
  const { tabVersion, check: checkTab } = useServedVersion(!isNative);
  const { server, updating, error, check: checkServer, update: updateServer } = useServerUpdater(isNative);
  const [published, setPublished] = useState<Release | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.started = "true";
  }, []);

  const checkNow = useCallback(async () => {
    setChecking(true);
    const [updater] = await Promise.all([checkServer(true), checkDevice(), checkTab()]);
    if (!isNative && !updater) setPublished(await fetchPublishedRelease().catch(() => null));
    setChecking(false);
  }, [isNative, checkServer, checkDevice, checkTab]);

  const run = useCallback(
    async (action: UpdateAction) => {
      if (action === "reload") window.location.reload();
      if (action === "switch") await switchVersion();
      if (action === "retryDevice") await checkDevice(true);
      if (action === "updateServer") {
        await updateServer();
        await checkTab();
      }
    },
    [checkDevice, checkTab, updateServer]
  );

  const value = useMemo(
    () => ({
      state: { version: APP_VERSION, isNative, deviceName: deviceName(isNative), tabVersion, device, server, published },
      busy: updating || checking,
      error,
      checkNow,
      run,
    }),
    [isNative, tabVersion, device, server, published, updating, checking, error, checkNow, run]
  );

  return <UpdatesContext.Provider value={value}>{children}</UpdatesContext.Provider>;
};
