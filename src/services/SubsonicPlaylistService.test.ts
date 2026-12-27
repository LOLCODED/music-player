import { vi } from "vitest";
import { SubsonicConfig } from "../config/subsonic";
import { removeFromPlaylist } from "./SubsonicPlaylistService";

const config: SubsonicConfig = {
  serverUrl: "https://music.example.com",
  username: "me",
  token: "t",
  salt: "s",
  appName: "TestApp",
  apiVersion: "1.16.1",
};

const removal = { playlistId: "p", songId: "c", index: 1, clearUnavailable: false };

function mockServer(visibleIds: string[], storedCount: number) {
  const payload = (url: string) => {
    if (url.includes("getPlaylists")) return { playlists: { playlist: [{ id: "p", songCount: storedCount }] } };
    if (url.includes("getPlaylist")) return { playlist: { id: "p", entry: visibleIds.map((id) => ({ id })) } };
    return {};
  };
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
    Response.json({ "subsonic-response": { status: "ok", ...payload(url) } })
  );
  vi.stubGlobal("fetch", fetchMock);
  return () => fetchMock.mock.calls.filter(([url]) => url.includes("updatePlaylist"));
}

afterEach(() => vi.unstubAllGlobals());

describe("removeFromPlaylist", () => {
  it("removes by position when every song is available", async () => {
    const updates = mockServer(["a", "c"], 2);
    await removeFromPlaylist(config, "", removal);
    expect(updates()).toHaveLength(1);
    expect(new URL(updates()[0][0]).searchParams.getAll("songIndexToRemove")).toEqual(["1"]);
  });

  it("rewrites the playlist when the server hides songs", async () => {
    const updates = mockServer(["a", "c", "d"], 4);
    await removeFromPlaylist(config, "", { ...removal, clearUnavailable: true });
    expect(updates()).toHaveLength(1);
    const body = updates()[0][1]?.body as URLSearchParams;
    expect(body.getAll("songIndexToRemove")).toEqual(["0", "1", "2", "3"]);
    expect(body.getAll("songIdToAdd")).toEqual(["a", "d"]);
  });

  it("changes nothing when hidden songs were not agreed to", async () => {
    const updates = mockServer(["a", "c"], 3);
    await expect(removeFromPlaylist(config, "", removal)).rejects.toThrow("unavailable");
    expect(updates()).toHaveLength(0);
  });

  it("changes nothing when another song is now at that position", async () => {
    const updates = mockServer(["a", "b", "c"], 3);
    await expect(removeFromPlaylist(config, "", removal)).rejects.toThrow("changed");
    expect(updates()).toHaveLength(0);
  });
});
