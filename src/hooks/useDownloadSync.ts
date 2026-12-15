import { useEffect } from "react";
import type { SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import type { SubsonicService } from "../services/SubsonicService";
import { downloadsAvailable } from "../services/DownloadsPlugin";
import { offlineStore, type DownloadUrlBuilder } from "../services/offlineStore";
import { collectionKey, withCollection, type OfflineCollection } from "../utils/offlineIndex";

function hasChanged(saved: OfflineCollection, playlist: SubsonicPlaylist, songs: SubsonicSong[]): boolean {
  return (
    saved.songIds.join() !== songs.map((s) => s.id).join() ||
    saved.item.coverArt !== playlist.coverArt ||
    saved.item.name !== playlist.name
  );
}

/** Brings a downloaded playlist in line with the server: new songs download, removed ones go. */
export async function syncSavedPlaylist(
  connection: string,
  playlist: SubsonicPlaylist,
  songs: SubsonicSong[]
): Promise<boolean> {
  const library = offlineStore.getSnapshot().index.libraries[connection];
  const saved = library?.collections[collectionKey("playlist", playlist.id)];
  if (!saved || !hasChanged(saved, playlist, songs)) return false;
  const collection: OfflineCollection = {
    kind: "playlist",
    item: playlist,
    songIds: songs.map((s) => s.id),
    quality: saved.quality,
  };
  await offlineStore.updateLibrary(connection, (lib) => withCollection(lib, collection, songs));
  return true;
}

async function syncAllPlaylists(connection: string, service: SubsonicService, isCancelled: () => boolean) {
  const library = offlineStore.getSnapshot().index.libraries[connection];
  const saved = Object.values(library?.collections ?? {}).filter((c) => c.kind === "playlist");
  for (const { item } of saved) {
    if (isCancelled()) return;
    try {
      const { playlist, songs } = await service.getPlaylist(item.id);
      await syncSavedPlaylist(connection, playlist, songs);
    } catch (err) {
      // Deleted on the server or a brief failure: keep what's downloaded.
      console.warn(`Couldn't refresh downloaded playlist ${item.name}:`, err);
    }
  }
}

/**
 * Whenever the server is reachable: refreshes downloaded playlists, then
 * finishes any downloads that were interrupted or failed.
 */
export function useDownloadSync(
  connection: string | null,
  service: SubsonicService | null,
  isOffline: boolean,
  urlFor: DownloadUrlBuilder
) {
  useEffect(() => {
    if (!downloadsAvailable() || !connection || !service || isOffline) return;
    let cancelled = false;
    (async () => {
      await offlineStore.load();
      await syncAllPlaylists(connection, service, () => cancelled);
      if (!cancelled) await offlineStore.downloadMissing(connection, urlFor);
    })().catch((err) => console.error("Couldn't sync downloads:", err));
    return () => {
      cancelled = true;
    };
  }, [connection, service, isOffline, urlFor]);
}
