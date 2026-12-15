import { describe, expect, it } from "vitest";
import type { OfflineState } from "../services/offlineStore";
import type { SubsonicSong } from "../types/subsonic";
import { emptyLibrary, withCollection, withSongs, type OfflineCollection } from "./offlineIndex";
import { downloadedLibraries, downloadedPlaylists, libraryBytes, localSongCopy } from "./offlineSelectors";

const song = (id: string) => ({ id, title: id, suffix: "mp3" }) as SubsonicSong;

describe("downloadedLibraries", () => {
  it("lists accounts with finished downloads, split into server and username", () => {
    const withMusic = withSongs(emptyLibrary("https://a.example.com|me"), [song("1"), song("2")], "original", true);
    const stillDownloading = withSongs(emptyLibrary("https://b.example.com|you"), [song("3")], "original", true);
    const state = {
      index: { version: 1, libraries: { "https://a.example.com|me": withMusic, "https://b.example.com|you": stillDownloading } },
      files: { [withMusic.songs["1"].file]: 10 },
    } as unknown as OfflineState;

    expect(downloadedLibraries(state)).toEqual([
      { connection: "https://a.example.com|me", serverUrl: "https://a.example.com", username: "me", songCount: 1 },
    ]);
  });
});

describe("downloaded playlists and sizes", () => {
  const connection = "https://a.example.com|me";
  const playlist = (id: string, name: string, songIds: string[]) =>
    ({ kind: "playlist", item: { id, name }, songIds, quality: "320" }) as OfflineCollection;

  function setup() {
    let library = withSongs(emptyLibrary(connection), [song("1"), song("2"), song("3")], "320", true);
    library = withCollection(library, playlist("p2", "Road trip", ["1", "2"]), [song("1"), song("2")]);
    library = withCollection(library, playlist("p1", "Airport", ["1"]), [song("1")]);
    library = withCollection(library, playlist("p3", "Waiting", ["3"]), [song("3")]);
    const state = {
      root: "file:///offline/",
      index: { version: 1, libraries: { [connection]: library } },
      files: { [library.songs["1"].file]: 100, [library.songs["2"].file]: 50 },
    } as unknown as OfflineState;
    return { state, library };
  }

  it("lists playlists with playable songs, by name, counting only finished files", () => {
    const { state, library } = setup();
    expect(downloadedPlaylists(state, library).map((p) => [p.playlist.name, p.songCount])).toEqual([
      ["Airport", 1],
      ["Road trip", 2],
    ]);
  });

  it("adds up the bytes of finished files", () => {
    const { state, library } = setup();
    expect(libraryBytes(state, library)).toBe(150);
    expect(libraryBytes(state, undefined)).toBe(0);
  });

  it("gives a finished song's local URL with the quality it was downloaded at", () => {
    const { state, library } = setup();
    expect(localSongCopy(state, library, "1")).toEqual({ url: `file:///offline/${library.songs["1"].file}`, quality: "320" });
    expect(localSongCopy(state, library, "3")).toBeUndefined();
  });
});
