import { useCallback, useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { checkDevice, confirmStart, switchVersion } from "../services/deviceUpdater";
import type { DeviceUpdate } from "../types/updates";

const CHECK_EVERY_MS = 30 * 60_000;
// Long enough that opening the app again feels like a fresh start.
const AWAY_BEFORE_SWITCH_MS = 60_000;

export function useDeviceUpdates() {
  const enabled = Capacitor.getPlatform() === "ios" && Capacitor.isPluginAvailable("LiveUpdate");
  const [device, setDevice] = useState<DeviceUpdate>({ status: enabled ? "checking" : "current" });
  const statusRef = useRef(device.status);
  const checkedAtRef = useRef(0);
  const checkingRef = useRef(false);
  useEffect(() => {
    statusRef.current = device.status;
  }, [device.status]);

  const check = useCallback(
    async (retry = false) => {
      if (!enabled || checkingRef.current) return;
      checkingRef.current = true;
      checkedAtRef.current = Date.now();
      await checkDevice(setDevice, retry);
      checkingRef.current = false;
    },
    [enabled]
  );

  useEffect(() => {
    if (!enabled) return;
    void confirmStart()
      .then((settled) => (settled ? check() : undefined))
      .catch((error) => console.error("Could not confirm this version", error));
  }, [enabled, check]);

  useEffect(() => {
    if (!enabled) return;
    let leftAt = Date.now();
    const handle = App.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) {
        leftAt = Date.now();
      } else if (statusRef.current === "ready" && Date.now() - leftAt >= AWAY_BEFORE_SWITCH_MS) {
        void switchVersion();
      } else if (Date.now() - checkedAtRef.current >= CHECK_EVERY_MS) {
        void check();
      }
    });
    return () => void handle.then((listener) => listener.remove()).catch(() => {});
  }, [enabled, check]);

  return { device, check };
}
