import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { SubsonicAlbum, SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import { streamQualityBitRate, type StreamQuality } from "../types/settings";
import { useAuth } from "./AuthContext";
import { downloadsAvailable } from "../services/DownloadsPlugin";
import { offlineStore, type DownloadUrlBuilder, type OfflineState } from "../services/offlineStore";
import { connectionKey } from "../utils/connectionKey";
import { COVER_ART_SIZE } from "../utils/constants";
import { toErrorMessage } from "../utils/errors";
import {
  withCollection,
  withoutCollection,
  withoutSong,
  withSongs,
  type CollectionKind,
  type OfflineCollection,
  type OfflineLibrary,
  type OfflineSong,
} from "../utils/offlineIndex";
import {
  collectionStatus,
  localSongCopy,
  songStatus,
  totalBytes,
  type CollectionDownloadStatus,
  type SongDownloadStatus,
} from "../utils/offlineSelectors";
import { syncSavedPlaylist, useDownloadSync } from "../hooks/useDownloadSync";
import { useToast } from "../hooks/useToast";
import type { DownloadedCopyLookup } from "../hooks/usePlaybackSource";
import DownloadDialog from "../components/DownloadDialog";
import Toast from "../components/Toast";

export type DownloadTarget =
  | { kind: "songs"; title: string; songs: SubsonicSong[] }
  | { kind: "playlist"; title: string; item: SubsonicPlaylist; songs: SubsonicSong[] }
  | { kind: "album"; title: string; item: SubsonicAlbum; songs: SubsonicSong[] };

interface DownloadsContextType {
  // This device can keep downloads (the iOS app).
  available: boolean;
  // Downloads can start now: available and the server is reachable.
  canDownload: boolean;
  // The signed-in account's key into the offline index.
  connection: string | null;
  // Stable across download progress, so playback code can hold on to it.
  downloadedCopy: DownloadedCopyLookup;
  // Asks for a quality, showing sizes against free space, then downloads.
  requestDownload: (target: DownloadTarget) => void;
  removeSong: (songId: string) => Promise<void>;
  removeCollection: (kind: CollectionKind, id: string) => Promise<void>;
  removeAll: () => Promise<void>;
  retryFailed: () => Promise<void>;
}

const noop = async () => {};

// Outside the provider (tests, or anywhere downloads don't apply) nothing is downloaded.
const UNAVAILABLE: DownloadsContextType = {
  available: false,
  canDownload: false,
  connection: null,
  downloadedCopy: () => undefined,
  requestDownload: () => {},
  removeSong: noop,
  removeCollection: noop,
  removeAll: noop,
  retryFailed: noop,
};

const DownloadsContext = createContext<DownloadsContextType>(UNAVAILABLE);

export const useDownloads = () => useContext(DownloadsContext);

// Download progress changes several times a second, so it is read from the
// store directly rather than through the context, and only where it's shown.
export function useOfflineLibrary(): { state: OfflineState; library: OfflineLibrary | undefined } {
  const { connection } = useDownloads();
  const state = useSyncExternalStore(offlineStore.subscribe, offlineStore.getSnapshot);
  return { state, library: connection ? state.index.libraries[connection] : undefined };
}

// Re-renders only when this song's status changes, not on every progress tick.
export function useSongDownloadStatus(songId: string): SongDownloadStatus {
  const { connection } = useDownloads();
  return useSyncExternalStore(offlineStore.subscribe, () => {
    const state = offlineStore.getSnapshot();
    return songStatus(state, connection ? state.index.libraries[connection] : undefined, songId);
  });
}

// The song's download once its file is complete; stable across progress ticks.
export function useDownloadedSong(songId: string): OfflineSong | undefined {
  const { connection } = useDownloads();
  return useSyncExternalStore(offlineStore.subscribe, () => {
    const state = offlineStore.getSnapshot();
    const entry = connection ? state.index.libraries[connection]?.songs[songId] : undefined;
    return entry && entry.file in state.files ? entry : undefined;
  });
}

/** Keeps a downloaded playlist matching the songs just loaded from the server. */
export function useKeepPlaylistInSync(playlist: SubsonicPlaylist | null, songs: SubsonicSong[]) {
  const { canDownload, connection, retryFailed } = useDownloads();
  useEffect(() => {
    if (!canDownload || !connection || !playlist) return;
    syncSavedPlaylist(connection, playlist, songs)
      .then((changed) => (changed ? retryFailed() : undefined))
      .catch((err) => console.error("Couldn't sync downloaded playlist:", err));
  }, [canDownload, connection, playlist, songs, retryFailed]);
}

export function useCollectionDownloadStatus(kind: CollectionKind, id: string): CollectionDownloadStatus {
  const { state, library } = useOfflineLibrary();
  return useMemo(() => collectionStatus(state, library, kind, id), [state, library, kind, id]);
}

function applyDownload(library: OfflineLibrary, target: DownloadTarget, quality: StreamQuality): OfflineLibrary {
  if (target.kind === "songs") return withSongs(library, target.songs, quality, true);
  const songIds = target.songs.map((s) => s.id);
  const collection = { kind: target.kind, item: target.item, songIds, quality } as OfflineCollection;
  return withCollection(library, collection, target.songs);
}

function useDownloadUrls(): DownloadUrlBuilder {
  const { subsonicService, isOffline } = useAuth();
  return useCallback<DownloadUrlBuilder>(
    (wanted) => {
      if (!subsonicService || isOffline) return "";
      return wanted.kind === "song"
        ? subsonicService.getStreamUrl(wanted.id, undefined, streamQualityBitRate(wanted.quality ?? "original"), false)
        : subsonicService.getCoverArtUrl(wanted.id, COVER_ART_SIZE);
    },
    [subsonicService, isOffline]
  );
}

export const DownloadsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { subsonicConfig, subsonicService, isOffline } = useAuth();
  const [available] = useState(downloadsAvailable);
  const state = useSyncExternalStore(offlineStore.subscribe, offlineStore.getSnapshot);
  const connection = subsonicConfig ? connectionKey(subsonicConfig.serverUrl, subsonicConfig.username) : null;
  const library = connection ? state.index.libraries[connection] : undefined;
  const canDownload = available && !isOffline && !!subsonicService && !!connection;
  const [pending, setPending] = useState<DownloadTarget | null>(null);
  const { toast, showToast } = useToast();
  const urlFor = useDownloadUrls();

  useEffect(() => {
    if (available) offlineStore.load().catch((err) => console.error("Couldn't read downloads:", err));
  }, [available]);

  useDownloadSync(connection, subsonicService, isOffline, urlFor);

  const change = useCallback(
    async (update: (library: OfflineLibrary) => OfflineLibrary) => {
      if (!connection) return;
      try {
        await offlineStore.updateLibrary(connection, update);
      } catch (err) {
        showToast(`Couldn't update downloads: ${toErrorMessage(err)}`);
      }
    },
    [connection, showToast]
  );

  const download = useCallback(
    async (target: DownloadTarget, quality: StreamQuality) => {
      if (!canDownload || !connection) return;
      await change((lib) => applyDownload(lib, target, quality));
      await offlineStore.downloadMissing(connection, urlFor).catch((err) => {
        showToast(`Couldn't start downloads: ${toErrorMessage(err)}`);
      });
    },
    [canDownload, connection, change, urlFor, showToast]
  );

  const requestDownload = useCallback(
    (target: DownloadTarget) => (canDownload ? setPending(target) : showToast("Connect to your server to download")),
    [canDownload, showToast]
  );

  const retryFailed = useCallback(async () => {
    if (canDownload && connection) await offlineStore.downloadMissing(connection, urlFor);
  }, [canDownload, connection, urlFor]);

  const downloadedCopy = useCallback<DownloadedCopyLookup>(
    (songId) => {
      const snapshot = offlineStore.getSnapshot();
      return localSongCopy(snapshot, connection ? snapshot.index.libraries[connection] : undefined, songId);
    },
    [connection]
  );

  const value = useMemo<DownloadsContextType>(
    () => ({
      available,
      canDownload,
      connection,
      downloadedCopy,
      requestDownload,
      removeSong: (songId) => change((lib) => withoutSong(lib, songId)),
      removeCollection: (kind, id) => change((lib) => withoutCollection(lib, kind, id)),
      removeAll: () => offlineStore.removeEverything(),
      retryFailed,
    }),
    [available, canDownload, connection, downloadedCopy, requestDownload, change, retryFailed]
  );

  return (
    <DownloadsContext.Provider value={value}>
      {children}
      {pending && (
        <DownloadDialog
          target={pending}
          library={library}
          downloadedBytes={totalBytes(state.files)}
          onConfirm={(quality) => {
            setPending(null);
            void download(pending, quality);
          }}
          onClose={() => setPending(null)}
        />
      )}
      <Toast message={toast} />
    </DownloadsContext.Provider>
  );
};
