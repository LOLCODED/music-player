import type { SubsonicAlbum, SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import { type StreamQuality, streamQualityBitRate } from "../types/settings";

export type CollectionKind = "playlist" | "album";

export interface OfflineSong {
  song: SubsonicSong;
  quality: StreamQuality;
  file: string;
  // Downloaded on its own, not just as part of a playlist or album.
  pinned: boolean;
}

export type OfflineCollection = { songIds: string[]; quality: StreamQuality } & (
  | { kind: "playlist"; item: SubsonicPlaylist }
  | { kind: "album"; item: SubsonicAlbum }
);

/** What one account on one server has asked to keep offline. */
export interface OfflineLibrary {
  folder: string;
  songs: Record<string, OfflineSong>;
  collections: Record<string, OfflineCollection>;
}

export interface OfflineIndex {
  version: 1;
  libraries: Record<string, OfflineLibrary>;
}

export interface WantedFile {
  file: string;
  kind: "song" | "cover";
  id: string;
  quality?: StreamQuality;
}

export const EMPTY_INDEX: OfflineIndex = { version: 1, libraries: {} };

const safeName = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "_");

// A short stable folder name per connection, so two servers' ids never collide.
export function libraryFolder(connection: string): string {
  let hash = 5381;
  for (let i = 0; i < connection.length; i++) hash = ((hash * 33) ^ connection.charCodeAt(i)) >>> 0;
  return `lib-${hash.toString(16)}`;
}

export const collectionKey = (kind: CollectionKind, id: string) => `${kind}:${id}`;

export function coverFile(library: OfflineLibrary, coverArtId: string): string {
  return `${library.folder}/covers/${safeName(coverArtId)}.jpg`;
}

function songFile(folder: string, song: SubsonicSong, quality: StreamQuality): string {
  const extension = quality === "original" ? safeName(song.suffix || "audio") : "mp3";
  return `${folder}/songs/${safeName(song.id)}.${extension}`;
}

export function emptyLibrary(connection: string): OfflineLibrary {
  return { folder: libraryFolder(connection), songs: {}, collections: {} };
}

/** Expected download size: the original file, or the length at the capped bitrate. */
export function estimateBytes(song: SubsonicSong, quality: StreamQuality): number {
  const kbps = streamQualityBitRate(quality);
  const original = song.size || 0;
  if (!kbps) return original;
  const transcoded = ((song.duration || 0) * kbps * 1000) / 8;
  return original > 0 ? Math.min(original, transcoded) : transcoded;
}

export function withSongs(
  library: OfflineLibrary,
  songs: SubsonicSong[],
  quality: StreamQuality,
  pinned: boolean
): OfflineLibrary {
  const next = { ...library.songs };
  for (const song of songs) {
    const existing = next[song.id];
    next[song.id] = existing
      ? { ...existing, song, pinned: existing.pinned || pinned }
      : { song, quality, file: songFile(library.folder, song, quality), pinned };
  }
  return { ...library, songs: next };
}

/** Adds or refreshes a playlist or album, keeping only the songs it holds now. */
export function withCollection(
  library: OfflineLibrary,
  collection: OfflineCollection,
  songs: SubsonicSong[]
): OfflineLibrary {
  const withItsSongs = withSongs(library, songs, collection.quality, false);
  const key = collectionKey(collection.kind, collection.item.id);
  return prune({ ...withItsSongs, collections: { ...withItsSongs.collections, [key]: collection } });
}

export function withoutCollection(library: OfflineLibrary, kind: CollectionKind, id: string): OfflineLibrary {
  const { [collectionKey(kind, id)]: _removed, ...collections } = library.collections;
  return prune({ ...library, collections });
}

export function withoutSong(library: OfflineLibrary, id: string): OfflineLibrary {
  const entry = library.songs[id];
  if (!entry) return library;
  return prune({ ...library, songs: { ...library.songs, [id]: { ...entry, pinned: false } } });
}

export function collectionsContaining(library: OfflineLibrary, songId: string): OfflineCollection[] {
  return Object.values(library.collections).filter((c) => c.songIds.includes(songId));
}

// Drops songs nothing asks for any more.
function prune(library: OfflineLibrary): OfflineLibrary {
  const referenced = new Set(Object.values(library.collections).flatMap((c) => c.songIds));
  const songs = Object.fromEntries(
    Object.entries(library.songs).filter(([id, entry]) => entry.pinned || referenced.has(id))
  );
  return { ...library, songs };
}

export function wantedFiles(library: OfflineLibrary): WantedFile[] {
  const covers = new Set<string>();
  const files: WantedFile[] = [];
  for (const entry of Object.values(library.songs)) {
    files.push({ file: entry.file, kind: "song", id: entry.song.id, quality: entry.quality });
    if (entry.song.coverArt) covers.add(entry.song.coverArt);
  }
  for (const collection of Object.values(library.collections)) {
    if (collection.item.coverArt) covers.add(collection.item.coverArt);
  }
  for (const id of covers) files.push({ file: coverFile(library, id), kind: "cover", id });
  return files;
}

export function allWantedFiles(index: OfflineIndex): Set<string> {
  return new Set(Object.values(index.libraries).flatMap((l) => wantedFiles(l).map((w) => w.file)));
}

export function parseIndex(json: string | undefined): OfflineIndex {
  if (!json) return EMPTY_INDEX;
  try {
    const parsed = JSON.parse(json) as OfflineIndex;
    return parsed?.version === 1 && parsed.libraries && typeof parsed.libraries === "object"
      ? parsed
      : EMPTY_INDEX;
  } catch {
    return EMPTY_INDEX;
  }
}
