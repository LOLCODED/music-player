import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SubsonicSong } from "../types/subsonic";
import { withCollection, withSongs } from "../utils/offlineIndex";

type Listener = (data: Record<string, unknown>) => void;

const plugin = vi.hoisted(() => ({
  files: {} as Record<string, number>,
  index: undefined as string | undefined,
  listeners: {} as Record<string, Listener>,
  enqueued: [] as { file: string; url: string }[],
  removed: [] as string[],
}));

vi.mock("./DownloadsPlugin", () => ({
  downloadsAvailable: () => true,
  Downloads: {
    readIndex: async () => ({ json: plugin.index }),
    writeIndex: async ({ json }: { json: string }) => {
      plugin.index = json;
    },
    getStatus: async () => ({ root: "file:///data/OfflineMusic/", files: { ...plugin.files }, active: [] }),
    enqueue: async ({ items }: { items: { file: string; url: string }[] }) => {
      plugin.enqueued.push(...items);
    },
    remove: async ({ files }: { files: string[] }) => {
      plugin.removed.push(...files);
    },
    addListener: async (event: string, handler: Listener) => {
      plugin.listeners[event] = handler;
      return { remove: async () => {} };
    },
  },
}));

const CONNECTION = "https://music.example.com|me";

const song = (id: string): SubsonicSong => ({
  id, parent: "al", title: id, album: "Album", artist: "Artist", size: 1000, duration: 10, path: "", suffix: "mp3", contentType: "audio/mpeg",
});

async function freshStore() {
  vi.resetModules();
  return (await import("./offlineStore")).offlineStore;
}

beforeEach(() => {
  Object.assign(plugin, { files: {}, index: undefined, listeners: {}, enqueued: [], removed: [] });
});

describe("offlineStore", () => {
  it("saves the index and downloads only what's missing", async () => {
    const store = await freshStore();
    await store.updateLibrary(CONNECTION, (lib) => withSongs(lib, [song("a"), song("b")], "original", true));
    const fileA = store.getSnapshot().index.libraries[CONNECTION].songs.a.file;
    plugin.listeners.finished({ file: fileA, bytes: 1000 });

    await store.downloadMissing(CONNECTION, (w) => `https://server/${w.id}`);

    expect(JSON.parse(plugin.index!).libraries[CONNECTION].songs.b).toBeDefined();
    expect(plugin.enqueued.map((item) => item.url)).toEqual(["https://server/b"]);
    expect(store.getSnapshot().progress).toHaveProperty(plugin.enqueued[0].file, 0);
  });

  it("records failures and retries them on the next pass", async () => {
    const store = await freshStore();
    await store.updateLibrary(CONNECTION, (lib) => withSongs(lib, [song("a")], "original", true));
    await store.downloadMissing(CONNECTION, () => "https://server/a");
    plugin.listeners.failed({ file: plugin.enqueued[0].file, message: "HTTP 500" });
    expect(Object.values(store.getSnapshot().failed)).toEqual(["HTTP 500"]);

    await store.downloadMissing(CONNECTION, () => "https://server/a");
    expect(plugin.enqueued).toHaveLength(2);
    expect(store.getSnapshot().failed).toEqual({});
  });

  it("deletes files nothing wants once a playlist is removed", async () => {
    const store = await freshStore();
    const collection = { kind: "playlist" as const, item: { id: "p", name: "P", songCount: 1, duration: 10, created: "" }, songIds: ["a"], quality: "original" as const };
    await store.updateLibrary(CONNECTION, (lib) => withCollection(lib, collection, [song("a")]));
    const file = store.getSnapshot().index.libraries[CONNECTION].songs.a.file;
    plugin.listeners.finished({ file, bytes: 1000 });

    await store.updateLibrary(CONNECTION, (lib) => ({ ...lib, collections: {}, songs: {} }));

    expect(plugin.removed).toEqual([file]);
    expect(store.getSnapshot().files).toEqual({});
  });
});
