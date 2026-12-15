import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SubsonicSong } from "../types/subsonic";
import { coverFile, emptyLibrary, withCollection, withSongs, type OfflineIndex } from "../utils/offlineIndex";
import { DEFAULT_ALBUM_ART } from "../utils/defaultArt";

const plugin = vi.hoisted(() => ({ index: "", files: {} as Record<string, number> }));

vi.mock("./DownloadsPlugin", () => ({
  downloadsAvailable: () => true,
  Downloads: {
    readIndex: async () => ({ json: plugin.index }),
    getStatus: async () => ({ root: "file:///data/OfflineMusic/", files: plugin.files, active: [] }),
    addListener: async () => ({ remove: async () => {} }),
  },
}));

const CONNECTION = "https://music.example.com|me";

const song = (id: string, extra: Partial<SubsonicSong> = {}): SubsonicSong => ({
  id, parent: "al-1", albumId: "al-1", title: `Title ${id}`, album: "Blue", artist: "Band", size: 1000, duration: 60,
  path: "", suffix: "mp3", contentType: "audio/mpeg", coverArt: "al-1", ...extra,
});

async function serviceWith(downloaded: string[]) {
  let library = emptyLibrary(CONNECTION);
  const songs = [song("a", { track: 2 }), song("b", { track: 1, starred: "2026" }), song("c", { track: 3 })];
  const playlist = { id: "pl", name: "Mix", songCount: 3, duration: 180, created: "", coverArt: "pl" };
  library = withCollection(library, { kind: "playlist", item: playlist, songIds: ["c", "a", "b"], quality: "original" }, songs);
  library = withSongs(library, [song("z", { albumId: "al-2", album: "Red" })], "original", true);
  const index: OfflineIndex = { version: 1, libraries: { [CONNECTION]: library } };
  plugin.index = JSON.stringify(index);
  plugin.files = Object.fromEntries(downloaded.map((id) => [library.songs[id].file, 1000]));
  plugin.files[coverFile(library, "al-1")] = 50;

  vi.resetModules();
  const { offlineStore } = await import("./offlineStore");
  await offlineStore.load();
  const { createOfflineSubsonicService } = await import("./OfflineSubsonicService");
  return { service: createOfflineSubsonicService(CONNECTION), library };
}

beforeEach(() => vi.resetModules());

describe("createOfflineSubsonicService", () => {
  it("lists playlists with only their downloaded songs, in playlist order", async () => {
    const { service } = await serviceWith(["a", "c"]);
    const [playlist] = await service.getPlaylists();
    expect(playlist).toMatchObject({ id: "pl", songCount: 2, duration: 120 });
    const { songs } = await service.getPlaylist("pl");
    expect(songs.map((s) => s.id)).toEqual(["c", "a"]);
  });

  it("hides playlists with nothing downloaded yet", async () => {
    const { service } = await serviceWith(["z"]);
    expect(await service.getPlaylists()).toEqual([]);
  });

  it("builds albums from downloaded songs, sorted by track", async () => {
    const { service } = await serviceWith(["a", "b", "z"]);
    const albums = await service.getAlbumList("alphabeticalByName");
    expect(albums.map((a) => [a.name, a.songCount])).toEqual([["Blue", 2], ["Red", 1]]);
    const { songs } = await service.getAlbum("al-1");
    expect(songs.map((s) => s.id)).toEqual(["b", "a"]);
  });

  it("searches and lists favorites among downloads", async () => {
    const { service } = await serviceWith(["a", "b", "z"]);
    expect((await service.searchSongs("red")).map((s) => s.id)).toEqual(["z"]);
    expect((await service.getStarred()).songs.map((s) => s.id)).toEqual(["b"]);
  });

  it("plays and shows art from local files", async () => {
    const { service, library } = await serviceWith(["a"]);
    expect(service.getStreamUrl("a")).toBe(`file:///data/OfflineMusic/${library.songs.a.file}`);
    expect(service.getStreamUrl("b")).toMatch(/^file:\/\/\/offline-unavailable\/b$/);
    expect(service.getCoverArtUrl("al-1")).toContain(coverFile(library, "al-1"));
    expect(service.getCoverArtUrl("pl")).toBe(DEFAULT_ALBUM_ART);
  });

  it("refuses changes to the library", async () => {
    const { service } = await serviceWith(["a"]);
    await expect(service.star("a", "song")).rejects.toThrow(/offline/i);
    await expect(service.createPlaylist("New")).rejects.toThrow(/offline/i);
  });
});
