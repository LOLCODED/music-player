import type { SubsonicAlbum, SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import type { OfflineState } from "../services/offlineStore";
import type { StreamQuality } from "../types/settings";
import { collectionKey, coverFile, type CollectionKind, type OfflineLibrary } from "./offlineIndex";

export type SongDownloadStatus = "none" | "downloading" | "downloaded" | "failed";

export interface CollectionDownloadStatus {
  saved: boolean;
  total: number;
  downloaded: number;
  downloading: number;
  failed: number;
  // 0–1 across the whole collection, counting partial downloads.
  progress: number;
}

export function songStatus(state: OfflineState, library: OfflineLibrary | undefined, songId: string): SongDownloadStatus {
  const entry = library?.songs[songId];
  if (!entry) return "none";
  if (entry.file in state.files) return "downloaded";
  if (entry.file in state.failed) return "failed";
  return "downloading";
}

export function collectionStatus(
  state: OfflineState,
  library: OfflineLibrary | undefined,
  kind: CollectionKind,
  id: string
): CollectionDownloadStatus {
  const collection = library?.collections[collectionKey(kind, id)];
  const status = { saved: !!collection, total: 0, downloaded: 0, downloading: 0, failed: 0, progress: 0 };
  if (!collection || !library) return status;
  let done = 0;
  for (const songId of collection.songIds) {
    const file = library.songs[songId]?.file;
    if (!file) continue;
    status.total++;
    if (file in state.files) {
      status.downloaded++;
      done++;
    } else if (file in state.failed) {
      status.failed++;
    } else {
      status.downloading++;
      done += state.progress[file] ?? 0;
    }
  }
  status.progress = status.total ? done / status.total : 0;
  return status;
}

export function downloadedSongs(state: OfflineState, library: OfflineLibrary | undefined): SubsonicSong[] {
  if (!library) return [];
  return Object.values(library.songs)
    .filter((entry) => entry.file in state.files)
    .map((entry) => entry.song);
}

export interface DownloadedLibrary {
  connection: string;
  serverUrl: string;
  username: string;
  songCount: number;
}

// Connection keys are "serverUrl|username" (see connectionKey).
function splitConnection(connection: string): { serverUrl: string; username: string } {
  const separator = connection.indexOf("|");
  return { serverUrl: connection.slice(0, separator), username: connection.slice(separator + 1) };
}

/** Every account with music on this device, whether or not it's signed in. */
export function downloadedLibraries(state: OfflineState): DownloadedLibrary[] {
  return Object.entries(state.index.libraries)
    .map(([connection, library]) => ({
      connection,
      ...splitConnection(connection),
      songCount: downloadedSongs(state, library).length,
    }))
    .filter((library) => library.songCount > 0);
}

export function localFileUrl(state: OfflineState, file: string): string | undefined {
  return file in state.files && state.root ? `${state.root}${file}` : undefined;
}

export function localSongUrl(state: OfflineState, library: OfflineLibrary | undefined, songId: string): string | undefined {
  return localSongCopy(state, library, songId)?.url;
}

export function localSongCopy(
  state: OfflineState,
  library: OfflineLibrary | undefined,
  songId: string
): { url: string; quality: StreamQuality } | undefined {
  const entry = library?.songs[songId];
  const url = entry && localFileUrl(state, entry.file);
  return url ? { url, quality: entry.quality } : undefined;
}

export function localCoverUrl(state: OfflineState, library: OfflineLibrary | undefined, coverArtId: string): string | undefined {
  return library ? localFileUrl(state, coverFile(library, coverArtId)) : undefined;
}

export function totalBytes(files: Record<string, number>): number {
  return Object.values(files).reduce((sum, bytes) => sum + bytes, 0);
}

const albumIdOf = (song: SubsonicSong) => song.albumId ?? song.parent;

/** Albums with at least one downloaded song, using the saved album when it was downloaded whole. */
export function downloadedAlbums(state: OfflineState, library: OfflineLibrary | undefined): SubsonicAlbum[] {
  const byId = new Map<string, SubsonicSong[]>();
  for (const song of downloadedSongs(state, library)) {
    const id = albumIdOf(song);
    byId.set(id, [...(byId.get(id) ?? []), song]);
  }
  return [...byId].map(([id, songs]) => {
    const saved = library?.collections[collectionKey("album", id)];
    const first = songs[0];
    const base: SubsonicAlbum = saved?.kind === "album"
      ? saved.item
      : { id, name: first.album, artist: first.artist, artistId: "", coverArt: first.coverArt, songCount: 0, duration: 0, created: "", year: first.year };
    return { ...base, songCount: songs.length, duration: songs.reduce((sum, s) => sum + (s.duration || 0), 0) };
  });
}

export function albumSongs(state: OfflineState, library: OfflineLibrary | undefined, albumId: string): SubsonicSong[] {
  return downloadedSongs(state, library)
    .filter((song) => albumIdOf(song) === albumId)
    .sort((a, b) => (a.discNumber ?? 1) - (b.discNumber ?? 1) || (a.track ?? 0) - (b.track ?? 0));
}

/** Bytes on disk for the given songs' complete files. */
export function songBytes(state: OfflineState, library: OfflineLibrary, songIds: string[]): number {
  return songIds.reduce((sum, id) => sum + (state.files[library.songs[id]?.file ?? ""] ?? 0), 0);
}

export function libraryBytes(state: OfflineState, library: OfflineLibrary | undefined): number {
  return library ? songBytes(state, library, Object.keys(library.songs)) : 0;
}

export interface DownloadedPlaylist {
  playlist: SubsonicPlaylist;
  // Songs of the playlist that can play offline.
  songCount: number;
}

/** Saved playlists with at least one song ready to play, by name. */
export function downloadedPlaylists(state: OfflineState, library: OfflineLibrary | undefined): DownloadedPlaylist[] {
  if (!library) return [];
  return Object.values(library.collections)
    .flatMap((collection) => {
      if (collection.kind !== "playlist") return [];
      const songCount = collection.songIds.filter((id) => (library.songs[id]?.file ?? "") in state.files).length;
      return songCount ? [{ playlist: collection.item, songCount }] : [];
    })
    .sort((a, b) => a.playlist.name.localeCompare(b.playlist.name));
}
