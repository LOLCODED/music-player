import { Capacitor } from "@capacitor/core";
import type { OfflineState } from "../services/offlineStore";
import type { OfflineLibrary } from "./offlineIndex";
import { localCoverUrl } from "./offlineSelectors";
import { DEFAULT_ALBUM_ART } from "./defaultArt";

/** A downloaded cover as an image the web view can load, or the default art. */
export function localCoverImage(state: OfflineState, library: OfflineLibrary | undefined, coverArtId?: string): string {
  const url = coverArtId ? localCoverUrl(state, library, coverArtId) : undefined;
  return url ? Capacitor.convertFileSrc(url) : DEFAULT_ALBUM_ART;
}
