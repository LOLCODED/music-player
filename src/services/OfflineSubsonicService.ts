import { Capacitor } from "@capacitor/core";
import type { SubsonicAlbum, SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import { DEFAULT_ALBUM_ART } from "../utils/defaultArt";
import { shuffleArray } from "../utils/shuffle";
import { collectionKey } from "../utils/offlineIndex";
import {
  albumSongs,
  downloadedAlbums,
  downloadedSongs,
  localCoverUrl,
  localSongUrl,
} from "../utils/offlineSelectors";
import { SubsonicError } from "./SubsonicBase";
import { offlineStore } from "./offlineStore";
import type { AlbumListType, SubsonicService } from "./SubsonicService";

export const OFFLINE_MESSAGE = "You're offline. Reconnect to your server to change your library.";

// A queue restored from before going offline can hold songs that aren't
// downloaded: they need a URL that fails, as an empty one drops them from it.
const unavailableUrl = (songId: string) => `file:///offline-unavailable/${encodeURIComponent(songId)}`;

const offlineFailure = async (): Promise<never> => {
  throw new SubsonicError(OFFLINE_MESSAGE);
};

const matches = (query: string, ...fields: (string | undefined)[]) => {
  const q = query.trim().toLowerCase();
  return fields.some((field) => field?.toLowerCase().includes(q));
};

const byName = (a: SubsonicAlbum, b: SubsonicAlbum) => a.name.localeCompare(b.name);

function sortAlbums(albums: SubsonicAlbum[], type: AlbumListType): SubsonicAlbum[] {
  if (type === "random") return shuffleArray(albums);
  if (type === "newest") return [...albums].sort((a, b) => b.created.localeCompare(a.created) || byName(a, b));
  if (type === "alphabeticalByArtist") {
    return [...albums].sort((a, b) => a.artist.localeCompare(b.artist) || byName(a, b));
  }
  return [...albums].sort(byName);
}

/**
 * Serves the library from what's downloaded on this device, for when the
 * server can't be reached. Anything that would change the library fails.
 */
export function createOfflineSubsonicService(connection: string): SubsonicService {
  const read = () => {
    const state = offlineStore.getSnapshot();
    return { state, library: state.index.libraries[connection] };
  };
  const songs = () => {
    const { state, library } = read();
    return downloadedSongs(state, library).sort((a, b) => a.title.localeCompare(b.title));
  };
  const albums = () => {
    const { state, library } = read();
    return downloadedAlbums(state, library);
  };

  const playlistSongs = (id: string): { playlist: SubsonicPlaylist; songs: SubsonicSong[] } | null => {
    const { state, library } = read();
    const saved = library?.collections[collectionKey("playlist", id)];
    if (!saved || saved.kind !== "playlist") return null;
    const available = new Map(downloadedSongs(state, library).map((s) => [s.id, s]));
    const list = saved.songIds.map((songId) => available.get(songId)).filter((s): s is SubsonicSong => !!s);
    const duration = list.reduce((sum, s) => sum + (s.duration || 0), 0);
    return { playlist: { ...saved.item, songCount: list.length, duration }, songs: list };
  };

  return {
    ping: async () => {
      throw new SubsonicError(OFFLINE_MESSAGE);
    },
    getAlbumList: async (type = "alphabeticalByName", size = 500, offset = 0) =>
      sortAlbums(albums(), type).slice(offset, offset + size),
    getAlbum: async (id: string) => {
      const { state, library } = read();
      const album = albums().find((a) => a.id === id);
      if (!album) throw new SubsonicError("This album isn't downloaded");
      return { album, songs: albumSongs(state, library, id) };
    },
    searchAlbums: async (query: string, count = 50, offset = 0) =>
      albums().filter((a) => matches(query, a.name, a.artist)).sort(byName).slice(offset, offset + count),
    getSongs: async (count = 50, offset = 0) => songs().slice(offset, offset + count),
    searchSongs: async (query: string, count = 50, offset = 0) =>
      songs().filter((s) => matches(query, s.title, s.artist, s.album)).slice(offset, offset + count),
    getStreamUrl: (songId: string) => {
      const { state, library } = read();
      return localSongUrl(state, library, songId) ?? unavailableUrl(songId);
    },
    getCoverArtUrl: (coverArtId: string) => {
      const { state, library } = read();
      const url = localCoverUrl(state, library, coverArtId);
      return url ? Capacitor.convertFileSrc(url) : DEFAULT_ALBUM_ART;
    },
    getPlaylists: async () => {
      const { library } = read();
      return Object.values(library?.collections ?? {})
        .flatMap((c) => (c.kind === "playlist" ? [playlistSongs(c.item.id)] : []))
        .filter((p): p is NonNullable<typeof p> => !!p && p.songs.length > 0)
        .map((p) => p.playlist);
    },
    getPlaylist: async (id: string) => {
      const result = playlistSongs(id);
      if (!result) throw new SubsonicError("This playlist isn't downloaded");
      return result;
    },
    createPlaylist: offlineFailure,
    deletePlaylist: offlineFailure,
    addToPlaylist: offlineFailure,
    removeFromPlaylist: offlineFailure,
    star: offlineFailure,
    unstar: offlineFailure,
    getStarred: async () => ({
      songs: songs().filter((s) => s.starred),
      albums: albums().filter((a) => a.starred),
    }),
  };
}
