import { useSettings } from "../contexts/SettingsContext";
import type { StreamQuality } from "../types/settings";
import { useIsCellular } from "./useIsCellular";

/** The quality the server streams at on the current network. */
export function useStreamingQuality(): StreamQuality {
  const { wifiStreamQuality, cellularStreamQuality } = useSettings();
  return useIsCellular() ? cellularStreamQuality : wifiStreamQuality;
}
