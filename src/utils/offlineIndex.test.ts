import { describe, expect, it } from "vitest";
import type { SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import {
  collectionsContaining,
  emptyLibrary,
  estimateBytes,
  libraryFolder,
  parseIndex,
  wantedFiles,
  withCollection,
  withoutCollection,
  withoutSong,
  withSongs,
  type OfflineCollection,
} from "./offlineIndex";

const song = (id: string, extra: Partial<SubsonicSong> = {}): SubsonicSong => ({
  id,
  parent: "album-1",
  title: `Song ${id}`,
  album: "Album",
  artist: "Artist",
  size: 30_000_000,
  duration: 200,
  path: "",
  suffix: "flac",
  contentType: "audio/flac",
  coverArt: "al-1",
  ...extra,
});

const playlist: SubsonicPlaylist = { id: "pl-1", name: "Road Trip", songCount: 2, duration: 400, created: "", coverArt: "pl-1" };

const playlistCollection = (songIds: string[]): OfflineCollection => ({
  kind: "playlist",
  item: playlist,
  songIds,
  quality: "320",
});

describe("estimateBytes", () => {
  it("uses the file size for originals", () => {
    expect(estimateBytes(song("a"), "original")).toBe(30_000_000);
  });

  it("estimates transcoded size from length and bitrate", () => {
    expect(estimateBytes(song("a"), "320")).toBe(8_000_000);
  });

  it("never estimates more than the original", () => {
    expect(estimateBytes(song("a", { size: 3_000_000 }), "320")).toBe(3_000_000);
  });
});

describe("library changes", () => {
  const library = emptyLibrary("https://music.example.com|me");

  it("names files per connection and quality", () => {
    const next = withSongs(library, [song("a/b")], "original", true);
    expect(next.songs["a/b"].file).toBe(`${libraryFolder("https://music.example.com|me")}/songs/a_b.flac`);
    expect(withSongs(library, [song("c")], "192", true).songs.c.file).toMatch(/songs\/c\.mp3$/);
  });

  it("keeps a song while a collection or a direct download still wants it", () => {
    let next = withCollection(library, playlistCollection(["a", "b"]), [song("a"), song("b")]);
    next = withSongs(next, [song("b")], "320", true);
    next = withoutCollection(next, "playlist", "pl-1");
    expect(Object.keys(next.songs)).toEqual(["b"]);
    expect(withoutSong(next, "b").songs).toEqual({});
  });

  it("drops songs removed from a refreshed playlist", () => {
    const first = withCollection(library, playlistCollection(["a", "b"]), [song("a"), song("b")]);
    const refreshed = withCollection(first, playlistCollection(["b", "c"]), [song("b"), song("c")]);
    expect(Object.keys(refreshed.songs).sort()).toEqual(["b", "c"]);
  });

  it("keeps the first download's quality when a song is downloaded again", () => {
    const first = withSongs(library, [song("a")], "original", true);
    expect(withSongs(first, [song("a")], "128", false).songs.a.quality).toBe("original");
  });

  it("finds the collections holding a song", () => {
    const next = withCollection(library, playlistCollection(["a"]), [song("a")]);
    expect(collectionsContaining(next, "a").map((c) => c.item.name)).toEqual(["Road Trip"]);
  });

  it("wants each song file and each cover once", () => {
    const next = withCollection(library, playlistCollection(["a", "b"]), [song("a"), song("b")]);
    const wanted = wantedFiles(next);
    expect(wanted.filter((w) => w.kind === "song")).toHaveLength(2);
    expect(wanted.filter((w) => w.kind === "cover").map((w) => w.id).sort()).toEqual(["al-1", "pl-1"]);
  });
});

describe("parseIndex", () => {
  it("falls back to an empty index for missing or unknown data", () => {
    expect(parseIndex(undefined).libraries).toEqual({});
    expect(parseIndex("not json").libraries).toEqual({});
    expect(parseIndex(JSON.stringify({ version: 2, libraries: {} })).libraries).toEqual({});
  });
});
