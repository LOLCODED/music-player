import { SubsonicConfig } from "../config/subsonic";
import { SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import { request, requestPost, toArray, SubsonicError } from "./SubsonicBase";

export async function getPlaylists(
  config: SubsonicConfig,
  salt: string
): Promise<SubsonicPlaylist[]> {
  const data = await request<{
    playlists: { playlist?: SubsonicPlaylist | SubsonicPlaylist[] };
  }>(config, salt, "getPlaylists");
  return toArray(data.playlists?.playlist);
}

export async function getPlaylist(
  config: SubsonicConfig,
  salt: string,
  id: string
): Promise<{ playlist: SubsonicPlaylist; songs: SubsonicSong[] }> {
  const data = await request<{
    playlist: SubsonicPlaylist & { entry?: SubsonicSong | SubsonicSong[] };
  }>(config, salt, "getPlaylist", { id });
  if (!data.playlist) {
    throw new SubsonicError("Playlist not found");
  }
  const { entry, ...playlist } = data.playlist;
  return { playlist, songs: toArray(entry) };
}

export async function createPlaylist(
  config: SubsonicConfig,
  salt: string,
  name: string,
  songIds?: string[]
): Promise<string> {
  const data = await request<{ playlist: { id: string } }>(
    config,
    salt,
    "createPlaylist",
    { name, songId: songIds }
  );
  if (!data.playlist?.id) {
    throw new SubsonicError("Server did not return the created playlist");
  }
  return data.playlist.id;
}

export async function deletePlaylist(
  config: SubsonicConfig,
  salt: string,
  id: string
): Promise<void> {
  await request(config, salt, "deletePlaylist", { id });
}

export async function addToPlaylist(
  config: SubsonicConfig,
  salt: string,
  playlistId: string,
  songIds: string[]
): Promise<void> {
  await request(config, salt, "updatePlaylist", {
    playlistId,
    songIdToAdd: songIds,
  });
}

// Navidrome leaves songs whose file is missing out of getPlaylist but still
// counts them, in songCount and in the positions updatePlaylist removes by.
export async function getUnavailableCount(
  config: SubsonicConfig,
  salt: string,
  playlistId: string,
  visibleCount: number
): Promise<number> {
  const playlists = await getPlaylists(config, salt);
  const total = playlists.find((p) => p.id === playlistId)?.songCount ?? visibleCount;
  return Math.max(0, total - visibleCount);
}

export interface PlaylistRemoval {
  playlistId: string;
  songId: string;
  index: number;
  clearUnavailable: boolean;
}

export async function removeFromPlaylist(
  config: SubsonicConfig,
  salt: string,
  { playlistId, songId, index, clearUnavailable }: PlaylistRemoval
): Promise<void> {
  const { songs } = await getPlaylist(config, salt, playlistId);
  if (songs[index]?.id !== songId) {
    throw new SubsonicError("This playlist has changed. Reload it and try again");
  }
  const unavailable = await getUnavailableCount(config, salt, playlistId, songs.length);
  if (unavailable === 0) {
    await request(config, salt, "updatePlaylist", { playlistId, songIndexToRemove: index });
    return;
  }
  if (!clearUnavailable) {
    throw new SubsonicError("Some songs here are unavailable now. Reload the playlist and try again");
  }
  await requestPost(config, salt, "updatePlaylist", {
    playlistId,
    songIndexToRemove: Array.from({ length: songs.length + unavailable }, (_, position) => position),
    songIdToAdd: songs.filter((_, position) => position !== index).map((song) => song.id),
  });
}
