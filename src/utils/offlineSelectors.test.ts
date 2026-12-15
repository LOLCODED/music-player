import { describe, expect, it } from "vitest";
import type { OfflineState } from "../services/offlineStore";
import type { SubsonicSong } from "../types/subsonic";
import { emptyLibrary, withSongs } from "./offlineIndex";
import { downloadedLibraries } from "./offlineSelectors";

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
